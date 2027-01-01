import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  Global,
  HttpException,
  Injectable,
  Module,
  createParamDecorator,
  ExecutionContext,
} from "@nestjs/common";
import { PrismaClient, Prisma } from "./generated/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Inject } from "@nestjs/common";
import { Config } from "./config";
import { Response, Request } from "express";
import { z } from "zod";

@Injectable()
export class Db extends PrismaClient {
  // Prisma qualifies ORM queries. Row locks and lease SQL also need the same search path.
  constructor(@Inject("config") config: Config) {
    const url = new URL(config.DATABASE_URL);
    const schema = z
      .string()
      .regex(/^[a-z_][a-z0-9_]*$/)
      .parse(url.searchParams.get("schema") ?? "public");
    if (url.searchParams.has("schema"))
      url.searchParams.set("options", "-c search_path=" + schema);
    super({
      adapter: new PrismaPg({ connectionString: url.href }, { schema }),
    });
  }
  async onModuleDestroy() {
    await this.$disconnect();
  }
}
@Global()
@Module({ providers: [Db], exports: [Db] })
export class DatabaseModule {}

export type User = { id: string; email: string };
export type SessionRequest = Request & { user: User };
export const Owner = createParamDecorator(
  (_: unknown, ctx: ExecutionContext) =>
    ctx.switchToHttp().getRequest<SessionRequest>().user.id,
);

export function fail(
  status: number,
  code: string,
  message: string,
  fields?: Record<string, string[]>,
): never {
  throw new HttpException({ error: { code, message, fields } }, status);
}
export function missing(): never {
  return fail(404, "NOT_FOUND", "Record not found.");
}
export function parse<T extends z.ZodTypeAny>(
  schema: T,
  value: unknown,
): z.output<T> {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const fields: Record<string, string[]> = Object.create(null);
  for (const issue of result.error.issues) {
    const key = String(issue.path[0] ?? "request");
    (fields[key] ??= []).push(issue.message);
  }
  fail(400, "VALIDATION_ERROR", "Check the highlighted fields.", fields);
}
export function uuid(value: string) {
  return parse(z.string().uuid(), value);
}
export function unique(error: unknown, code: string, message: string): never {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  )
    fail(409, code, message);
  throw error;
}
@Catch()
export class Errors implements ExceptionFilter {
  catch(e: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    res.set("Cache-Control", "no-store");
    if (e instanceof HttpException) {
      const body = e.getResponse();
      if (
        typeof body === "object" &&
        "error" in body &&
        typeof body.error === "object"
      )
        return res.status(e.getStatus()).json(body);
      if (e.getStatus() === 404)
        return res
          .status(404)
          .json({ error: { code: "NOT_FOUND", message: "Record not found." } });
      if (e.getStatus() < 500)
        return res
          .status(400)
          .json({
            error: { code: "VALIDATION_ERROR", message: "Invalid request." },
          });
    }
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2025")
      return res
        .status(404)
        .json({ error: { code: "NOT_FOUND", message: "Record not found." } });
    return res
      .status(500)
      .json({
        error: {
          code: "INTERNAL_ERROR",
          message: "An unexpected error occurred.",
        },
      });
  }
}
