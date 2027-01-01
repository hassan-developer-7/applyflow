import {
  Controller,
  Get,
  HttpCode,
  Inject,
  Injectable,
  Module,
  Param,
  Post,
  SetMetadata,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { Applications, ApplicationsModule } from "./applications";
import { Skills, SkillsModule, normalize } from "./skills";
import { Db, Owner, fail, uuid } from "./common";
import { Provider, run, output } from "./providers";

const conflict = () =>
  fail(409, "ANALYSIS_IN_PROGRESS", "Another analysis owns this run.");
const timeout = () => fail(504, "ANALYSIS_TIMEOUT", "Analysis timed out.");
@Injectable()
class Analysis {
  constructor(
    @Inject(Db) private db: Db,
    @Inject(Applications) private apps: Applications,
    @Inject(Skills) private skills: Skills,
    @Inject("provider") private provider: Provider,
    @Inject("providerTimeout") private providerTimeout: number,
  ) {}
  async read(userId: string, id: string) {
    const { analysis, descriptionRevision } =
      await this.db.application.findUniqueOrThrow({
        where: { userId, id },
        select: { analysis: true, descriptionRevision: true },
      });
    if (!analysis) fail(404, "ANALYSIS_NOT_FOUND", "No analysis yet.");
    const names = new Set(
      (await this.skills.list(userId)).items.map((s) => normalize(s.name)),
    );
    const requiredSkills = output.shape.requiredSkills.parse(
      analysis.requiredSkills,
    );
    return {
      id: analysis.id,
      applicationId: id,
      summary: analysis.summary,
      analyzedAt: analysis.analyzedAt,
      isStale: analysis.analyzedDescriptionRevision !== descriptionRevision,
      requiredSkills,
      matchedSkills: requiredSkills.filter((s) => names.has(normalize(s))),
      missingSkills: requiredSkills.filter((s) => !names.has(normalize(s))),
    };
  }
  async analyze(userId: string, id: string) {
    const token = randomUUID();
    const deadline = performance.now() + 40000;
    const snapshot = await this.db.$transaction(async (tx) => {
      const row = await this.apps.lock(tx, userId, id);
      if (row.active) conflict();
      if (!row.jobDescription)
        fail(400, "VALIDATION_ERROR", "Description required.", {
          jobDescription: ["Save a job description first."],
        });
      // Raw lease writes deliberately leave the application business timestamp alone.
      await tx.$executeRaw`UPDATE "Application" SET "analysisLeaseToken"=${token}::uuid,
 "analysisLeaseExpiresAt"=clock_timestamp()+interval '60 seconds'
 WHERE id=${id}::uuid AND "userId"=${userId}::uuid`;
      return {
        description: row.jobDescription,
        revision: row.descriptionRevision,
      };
    });

    try {
      const result = await run(
        this.provider,
        snapshot.description,
        Math.min(this.providerTimeout, deadline - performance.now()),
      );
      const remaining = Math.floor(deadline - performance.now());
      if (remaining <= 0) timeout();
      await this.db.$transaction(
        async (tx) => {
          const row = await this.apps.lock(tx, userId, id);
          if (row.descriptionRevision !== snapshot.revision)
            fail(
              409,
              "APPLICATION_CHANGED",
              "Description changed during analysis.",
            );
          if (row.analysisLeaseToken !== token || !row.active) conflict();
          if (result.failure === "timeout" || performance.now() >= deadline)
            timeout();
          if (!result.data)
            fail(502, "ANALYSIS_PROVIDER_ERROR", "Analysis unavailable.");
          const data = {
            ...result.data,
            analyzedDescriptionRevision: snapshot.revision,
            analyzedAt: new Date(),
          };
          await tx.jobAnalysis.upsert({
            where: { applicationId: id },
            create: { applicationId: id, ...data },
            update: data,
          });
          const cleared =
            await tx.$executeRaw`UPDATE "Application" SET "analysisLeaseToken"=NULL,"analysisLeaseExpiresAt"=NULL WHERE id=${id}::uuid AND "userId"=${userId}::uuid AND "analysisLeaseToken"=${token}::uuid AND "analysisLeaseExpiresAt">clock_timestamp()`;
          if (!cleared) conflict();
          if (performance.now() >= deadline) timeout();
        },
        {
          maxWait: Math.min(2000, remaining),
          timeout: Math.min(5000, remaining),
        },
      );
    } catch (error) {
      // An expired lease can be reclaimed even if the database is unavailable during cleanup.
      await this.db
        .$executeRaw`UPDATE "Application" SET "analysisLeaseToken"=NULL,"analysisLeaseExpiresAt"=NULL WHERE id=${id}::uuid AND "userId"=${userId}::uuid AND "analysisLeaseToken"=${token}::uuid`.catch(
        () => undefined,
      );
      throw error;
    }
    return this.read(userId, id);
  }
}
@Controller("applications/:id/analysis")
class AnalysisController {
  constructor(@Inject(Analysis) private service: Analysis) {}
  @Get() read(@Owner() user: string, @Param("id") id: string) {
    return this.service.read(user, uuid(id));
  }
  @Post()
  @HttpCode(200)
  @SetMetadata("analysis", true)
  analyze(@Owner() user: string, @Param("id") id: string) {
    return this.service.analyze(user, uuid(id));
  }
}
@Module({
  imports: [ApplicationsModule, SkillsModule],
  controllers: [AnalysisController],
  providers: [Analysis],
})
export class AnalysisModule {}
