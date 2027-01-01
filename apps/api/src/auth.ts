import {
  Body,
  CanActivate,
  Controller,
  ExecutionContext,
  Get,
  HttpCode,
  Inject,
  Injectable,
  Module,
  Post,
  Req,
  Res,
  SetMetadata,
} from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { Response } from "express";
import * as argon from "argon2";
import jwt from "jsonwebtoken";
import { parse as cookies } from "cookie";
import { z } from "zod";
import { Db, fail, parse, SessionRequest, unique, User } from "./common";
import { Config } from "./config";

const cookie = "applyflow_session";
const credentials = z
  .object({
    email: z.string().trim().toLowerCase().email().max(254),
    password: z.string().min(1).max(128),
  })
  .strict();
const registration = credentials.extend({
  password: z.string().min(12).max(128),
});
const profile = { id: true, email: true };
export const hashPassword = (password: string) =>
  argon.hash(password, {
    type: argon.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1,
  });
@Injectable()
class AuthService {
  constructor(
    @Inject(Db) private db: Db,
    @Inject("config") private config: Config,
  ) {}
  async register(data: z.infer<typeof credentials>) {
    const passwordHash = await hashPassword(data.password);
    return this.db.user
      .create({ data: { email: data.email, passwordHash }, select: profile })
      .catch((e) => unique(e, "EMAIL_IN_USE", "Email already registered."));
  }
  async login({ email, password }: z.infer<typeof credentials>) {
    const user = await this.db.user.findUnique({ where: { email } });
    const valid = user
      ? await argon.verify(user.passwordHash, password)
      : await hashPassword(password).then(() => false);
    if (!user || !valid)
      fail(401, "INVALID_CREDENTIALS", "Invalid email or password.");
    return { id: user.id, email: user.email };
  }
  session(res: Response, user?: User) {
    const options = {
      httpOnly: true,
      sameSite: "lax" as const,
      path: "/",
      secure: this.config.secure,
    };
    if (!user) {
      res.clearCookie(cookie, options);
      return;
    }
    const token = jwt.sign({}, this.config.JWT_SECRET, {
      subject: user.id,
      expiresIn: 3600,
      algorithm: "HS256",
    });
    res.cookie(cookie, token, { ...options, maxAge: 3600000 });
    return user;
  }
  async identify(req: SessionRequest) {
    let sub;
    try {
      const token = cookies(req.headers.cookie ?? "")[cookie];
      if (!token) return null;
      const payload = jwt.verify(token, this.config.JWT_SECRET, {
        algorithms: ["HS256"],
      });
      if (
        typeof payload === "string" ||
        !payload.exp ||
        !z.string().uuid().safeParse(payload.sub).success
      )
        return null;
      sub = payload.sub as string;
    } catch {
      return null;
    }
    return this.db.user.findUnique({ where: { id: sub }, select: profile });
  }
}
@Injectable()
class Security implements CanActivate {
  constructor(
    @Inject(AuthService) private auth: AuthService,
    @Inject("config") private config: Config,
  ) {}
  private windows = new Map<string, { until: number; count: number }>();
  private limit(key: string, max: number, res: Response) {
    const now = Date.now();
    for (const [k, v] of this.windows)
      if (v.until <= now) this.windows.delete(k);
    const window = this.windows.get(key) ?? { until: now + 60000, count: 0 };
    this.windows.set(key, window);
    if (++window.count > max) {
      res.set("Retry-After", String(Math.ceil((window.until - now) / 1000)));
      fail(429, "RATE_LIMITED", "Try again later.");
    }
  }
  async canActivate(ctx: ExecutionContext) {
    const http = ctx.switchToHttp(),
      req = http.getRequest<SessionRequest>(),
      res = http.getResponse<Response>();
    res.set("Cache-Control", "no-store");
    if (
      !["GET", "HEAD"].includes(req.method) &&
      !this.config.TRUSTED_ORIGINS.includes(req.headers.origin ?? "")
    )
      fail(403, "ORIGIN_NOT_ALLOWED", "Trusted origin required.");
    const hasBody =
      Number(req.headers["content-length"]) > 0 ||
      req.headers["transfer-encoding"];
    if (
      hasBody &&
      (!req.is("application/json") ||
        !Reflect.getMetadata("body", ctx.getHandler()))
    )
      fail(400, "VALIDATION_ERROR", "Unexpected request body.");
    if (
      !Reflect.getMetadata("query", ctx.getHandler()) &&
      Object.keys(req.query).length
    )
      fail(400, "VALIDATION_ERROR", "Unexpected query parameters.");
    if (Reflect.getMetadata("public", ctx.getHandler())) {
      if (Reflect.getMetadata("body", ctx.getHandler()))
        this.limit("auth:" + req.ip, 20, res);
      return true;
    }
    const user = await this.auth.identify(req);
    if (!user) fail(401, "UNAUTHENTICATED", "Sign in required.");
    req.user = user;
    if (Reflect.getMetadata("analysis", ctx.getHandler()))
      this.limit("analysis:" + user.id, 10, res);
    return true;
  }
}
@Controller("auth")
class AuthController {
  constructor(@Inject(AuthService) private service: AuthService) {}
  @Post("register")
  @SetMetadata("public", true)
  @SetMetadata("body", true)
  async register(
    @Body() body: unknown,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.service.session(
      res,
      await this.service.register(parse(registration, body)),
    );
  }
  @Post("login")
  @HttpCode(200)
  @SetMetadata("public", true)
  @SetMetadata("body", true)
  async login(
    @Body() body: unknown,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.service.session(
      res,
      await this.service.login(parse(credentials, body)),
    );
  }
  @Post("logout")
  @HttpCode(204)
  @SetMetadata("public", true)
  logout(@Res({ passthrough: true }) res: Response) {
    this.service.session(res);
  }
  @Get("me") me(@Req() req: SessionRequest) {
    return req.user;
  }
}
@Module({
  controllers: [AuthController],
  providers: [AuthService, { provide: APP_GUARD, useClass: Security }],
})
export class AuthModule {}
