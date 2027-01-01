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
  SetMetadata,
} from "@nestjs/common";
import { z } from "zod";
import { Db, Owner, parse, unique, uuid } from "./common";
export const normalize = (s: string) =>
  s
    .normalize("NFKC")
    .replace(/\p{White_Space}+/gu, " ")
    .trim()
    .toLowerCase();
export const skillName = z
  .string()
  .trim()
  .refine((s) => !s.includes("\0"))
  .refine((s) => {
    const n = [...normalize(s)].length;
    return n > 0 && n <= 80;
  }, "Enter a skill of 1–80 characters.");
const dto = z.object({ name: skillName }).strict();
const select = { name: true, id: true };
@Injectable()
export class Skills {
  constructor(@Inject(Db) private db: Db) {}
  async list(userId: string) {
    return {
      items: await this.db.skill.findMany({
        where: { userId },
        select,
        orderBy: { normalizedName: "asc" },
      }),
    };
  }
  async save(userId: string, name: string, id?: string) {
    const data = { name, normalizedName: normalize(name) };
    try {
      return id
        ? await this.db.skill.update({ where: { id, userId }, data, select })
        : await this.db.skill.create({ data: { ...data, userId }, select });
    } catch (e) {
      unique(e, "SKILL_ALREADY_EXISTS", "Skill already exists.");
    }
  }
  async delete(userId: string, id: string) {
    await this.db.skill.delete({ where: { id, userId } });
  }
}
@Controller("skills")
class SkillsController {
  constructor(@Inject(Skills) private skills: Skills) {}
  @Get() list(@Owner() user: string) {
    return this.skills.list(user);
  }
  @Post()
  @SetMetadata("body", true)
  create(@Owner() user: string, @Body() body: unknown) {
    return this.skills.save(user, parse(dto, body).name);
  }
  @Patch(":id")
  @SetMetadata("body", true)
  rename(
    @Owner() user: string,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    return this.skills.save(user, parse(dto, body).name, uuid(id));
  }
  @Delete(":id")
  @HttpCode(204)
  delete(@Owner() user: string, @Param("id") id: string) {
    return this.skills.delete(user, uuid(id));
  }
}
@Module({
  controllers: [SkillsController],
  providers: [Skills],
  exports: [Skills],
})
export class SkillsModule {}
