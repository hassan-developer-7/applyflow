import { z } from "zod";
export function configuration(env: NodeJS.ProcessEnv) {
  const config = z
    .object({
      DATABASE_URL: z.string().url(),
      JWT_SECRET: z.string().trim().min(32),
      TRUSTED_ORIGINS: z
        .string()
        .transform((s) => s.split(",").map((o) => o.trim()))
        .pipe(
          z.array(
            z
              .string()
              .url()
              .refine((o) => /^https?:/.test(o) && new URL(o).origin === o),
          ),
        ),
      AI_PROVIDER: z.enum(["mock", "gemini"]).default("mock"),
      GEMINI_MODEL: z
        .string()
        .regex(/^[\w.-]+$/)
        .default("gemini-2.5-flash"),
      GEMINI_API_KEY: z.string().optional(),
    })
    .parse(env);
  if (config.AI_PROVIDER === "gemini" && !config.GEMINI_API_KEY?.trim())
    throw Error("Missing Gemini credentials");
  const secure =
    (env.NODE_ENV === "production" &&
      !config.TRUSTED_ORIGINS.every(
        (o) => o === "http://localhost:3000" && env.LOCAL_COMPOSE === "1",
      )) ||
    config.TRUSTED_ORIGINS.some((o) => o.startsWith("https:"));
  if (secure && config.TRUSTED_ORIGINS.some((o) => !o.startsWith("https:")))
    throw Error("HTTPS required");
  return { ...config, secure };
}
export type Config = ReturnType<typeof configuration>;
