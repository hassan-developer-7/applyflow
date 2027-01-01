import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Injectable,
  Module,
  Param,
  Patch,
  Post,
  Query,
  SetMetadata,
} from "@nestjs/common";
import { ApplicationStatus, Prisma } from "./generated/client";
import { z } from "zod";
import { Db, Owner, missing, parse, uuid } from "./common";

const title = z
  .string()
  .trim()
  .refine((s) => !s.includes("\0"))
  .pipe(z.string().min(1).max(120));
const status = z.nativeEnum(ApplicationStatus);
const createDto = z
  .object({
    company: title,
    jobTitle: title,
    status: status.optional(),
    appliedOn: z
      .string()
      .date()
      .refine((s) => !s.startsWith("0000"))
      .transform((s) => new Date(s + "T00:00:00Z"))
      .nullish(),
    jobDescription: z
      .string()
      .trim()
      .refine((s) => !s.includes("\0"))
      .pipe(z.string().min(1).max(20000))
      .nullish(),
  })
  .strict();
const patchDto = createDto
  .partial()
  .refine(
    (data) => Object.keys(data).length > 0,
    "Provide at least one change.",
  );
const positive = z
  .string()
  .regex(/^[1-9]\d*$/)
  .transform(Number)
  .pipe(z.number().int().max(2147483647));
const filters = z
  .object({
    status: status.optional(),
    page: positive.default("1"),
    pageSize: positive.pipe(z.number().max(100)).default("20"),
  })
  .strict()
  .refine((q) => (q.page - 1) * q.pageSize <= 2147483647, "Page out of range.");
const select = {
  id: true,
  company: true,
  jobTitle: true,
  status: true,
  appliedOn: true,
  jobDescription: true,
  createdAt: true,
  updatedAt: true,
} as const;
function view(row: Prisma.ApplicationGetPayload<{ select: typeof select }>) {
  return {
    ...row,
    appliedOn: row.appliedOn?.toISOString().slice(0, 10) ?? null,
  };
}

@Injectable()
export class Applications {
  constructor(@Inject(Db) private db: Db) {}
  async list(
    userId: string,
    { status, page, pageSize }: z.infer<typeof filters>,
  ) {
    const where = { userId, status };
    const [items, total] = await this.db.$transaction(
      [
        this.db.application.findMany({
          where,
          select,
          skip: (page - 1) * pageSize,
          take: pageSize,
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        }),
        this.db.application.count({ where }),
      ],
      { isolationLevel: "RepeatableRead" },
    );
    return { items: items.map(view), total, page, pageSize };
  }
  async get(userId: string, id: string) {
    return view(
      await this.db.application.findUniqueOrThrow({
        where: { userId, id },
        select,
      }),
    );
  }
  async create(userId: string, data: z.infer<typeof createDto>) {
    return view(
      await this.db.application.create({ data: { ...data, userId }, select }),
    );
  }
  async lock(tx: Prisma.TransactionClient, userId: string, id: string) {
    const [row] = await tx.$queryRaw<
      {
        jobDescription: string | null;
        descriptionRevision: bigint;
        analysisLeaseToken: string | null;
        active: boolean;
      }[]
    >`
 SELECT "jobDescription","descriptionRevision","analysisLeaseToken","analysisLeaseExpiresAt">clock_timestamp() AS active
 FROM "Application" WHERE id=${id}::uuid AND "userId"=${userId}::uuid FOR UPDATE`;
    return row ?? missing();
  }
  patch(userId: string, id: string, data: z.infer<typeof patchDto>) {
    return this.db.$transaction(async (tx) => {
      const row = await this.lock(tx, userId, id);
      const changed =
        data.jobDescription !== undefined &&
        data.jobDescription !== row.jobDescription;
      return view(
        await tx.application.update({
          where: { userId, id },
          select,
          data: {
            ...data,
            ...(changed ? { descriptionRevision: { increment: 1 } } : {}),
          },
        }),
      );
    });
  }
  async delete(userId: string, id: string) {
    await this.db.application.delete({ where: { userId, id } });
  }
}
@Controller("applications")
class ApplicationController {
  constructor(@Inject(Applications) private apps: Applications) {}
  @Get()
  @SetMetadata("query", true)
  list(@Owner() user: string, @Query() query: unknown) {
    return this.apps.list(user, parse(filters, query));
  }
  @Post()
  @SetMetadata("body", true)
  create(@Owner() user: string, @Body() body: unknown) {
    return this.apps.create(user, parse(createDto, body));
  }
  @Get(":id") get(@Owner() user: string, @Param("id") id: string) {
    return this.apps.get(user, uuid(id));
  }
  @Patch(":id")
  @SetMetadata("body", true)
  patch(@Owner() user: string, @Param("id") id: string, @Body() body: unknown) {
    return this.apps.patch(user, uuid(id), parse(patchDto, body));
  }
  @Delete(":id")
  @HttpCode(204)
  delete(@Owner() user: string, @Param("id") id: string) {
    return this.apps.delete(user, uuid(id));
  }
}
@Module({
  controllers: [ApplicationController],
  providers: [Applications],
  exports: [Applications],
})
export class ApplicationsModule {}

@Injectable()
class Dashboard {
  constructor(@Inject(Db) private db: Db) {}
  async stats(userId: string) {
    const rows = await this.db.application.groupBy({
      by: ["status"],
      where: { userId },
      _count: true,
    });
    const byStatus = Object.fromEntries(
      Object.values(ApplicationStatus).map((s) => [s, 0]),
    );
    let total = 0;
    for (const row of rows) {
      byStatus[row.status] = row._count;
      total += row._count;
    }
    return { total, byStatus };
  }
}
@Controller("dashboard")
class DashboardController {
  constructor(@Inject(Dashboard) private dashboard: Dashboard) {}
  @Get("stats") stats(@Owner() user: string) {
    return this.dashboard.stats(user);
  }
}
@Module({ controllers: [DashboardController], providers: [Dashboard] })
export class DashboardModule {}
