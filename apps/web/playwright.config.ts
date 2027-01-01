import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";
const baseURL = "http://127.0.0.1:3200";
export default defineConfig({
  testDir: "test",
  testMatch: "**/*.spec.ts",
  workers: 1,
  timeout: 120000,
  expect: { timeout: 45000 },
  reporter: "list",
  use: {
    baseURL,
    launchOptions: {
      executablePath:
        process.env.CHROMIUM_PATH ||
        (!process.env.CI && existsSync("/usr/bin/chromium")
          ? "/usr/bin/chromium"
          : undefined),
    },
  },
  webServer: [
    {
      command:
        "node --env-file-if-exists=../../.env --import tsx test/browser-server.ts",
      cwd: "../api",
      env: { NODE_ENV: "test" },
      url: "http://127.0.0.1:3201/ready",
      gracefulShutdown: { signal: "SIGTERM", timeout: 10000 },
      timeout: 120000,
    },
    {
      command: "node_modules/.bin/next dev --webpack -H 127.0.0.1 -p 3200",
      env: {
        NEXT_TELEMETRY_DISABLED: "1",
        API_ORIGIN: "http://127.0.0.1:3201",
        TRUSTED_ORIGINS: baseURL,
      },
      url: baseURL,
      timeout: 240000,
    },
  ],
});
