import "reflect-metadata";
import { Module } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { DatabaseModule, Errors } from "./common";
import { AuthModule } from "./auth";
import { ApplicationsModule, DashboardModule } from "./applications";
import { SkillsModule } from "./skills";
import { AnalysisModule } from "./analysis";
import { Config } from "./config";
import { Gemini, Mock, Provider } from "./providers";

export async function createApp(
  config: Config,
  provider: Provider = config.AI_PROVIDER === "gemini"
    ? new Gemini(config.GEMINI_API_KEY!, config.GEMINI_MODEL)
    : new Mock(),
  providerTimeout = 30000,
) {
  @Module({})
  class Settings {}
  @Module({
    imports: [
      {
        module: Settings,
        global: true,
        providers: [
          { provide: "providerTimeout", useValue: providerTimeout },
          { provide: "config", useValue: config },
          { provide: "provider", useValue: provider },
        ],
        exports: ["config", "provider", "providerTimeout"],
      },
      DatabaseModule,
      AuthModule,
      ApplicationsModule,
      DashboardModule,
      SkillsModule,
      AnalysisModule,
    ],
  })
  class AppModule {}
  const app = await NestFactory.create(AppModule, {
    logger: false,
    abortOnError: false,
  });
  app.setGlobalPrefix("api/v1");
  app.useGlobalFilters(new Errors());
  if (process.env.NODE_ENV !== "test") app.enableShutdownHooks();
  return app;
}
