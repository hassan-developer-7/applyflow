import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { readFileSync, readdirSync } from "node:fs";
import { createApp } from "../src/app";
import { configuration } from "../src/config";
async function main() {
  const url = new URL(
    process.env.TEST_DATABASE_URL ??
      "postgresql://applyflow:local-only@127.0.0.1:5433/applyflow",
  );
  if (url.href === process.env.DATABASE_URL)
    throw Error("Use an isolated test database.");
  const schema = "browser_" + randomUUID().replaceAll("-", "");
  const db = new Client({ connectionString: url.href });
  await db.connect();
  await db.query("CREATE SCHEMA " + schema);
  const dispose = async () => {
    await db.query("DROP SCHEMA " + schema + " CASCADE");
    await db.end();
  };
  try {
    await db.query("SET search_path TO " + schema);
    for (const dir of readdirSync("prisma/migrations", { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .sort((a, b) => a.name.localeCompare(b.name)))
      await db.query(
        readFileSync(
          "prisma/migrations/" + dir.name + "/migration.sql",
          "utf8",
        ),
      );
    url.searchParams.set("schema", schema);
    const app = await createApp(
      configuration({
        DATABASE_URL: url.href,
        JWT_SECRET: randomUUID(),
        TRUSTED_ORIGINS: "http://127.0.0.1:3200",
      }),
    );
    app
      .getHttpAdapter()
      .getInstance()
      .get("/ready", (_: unknown, res: { send: (s: string) => void }) =>
        res.send("ok"),
      );
    process.once("SIGTERM", async () => {
      await app.close();
      await dispose();
    });
    await app.listen(3201, "127.0.0.1");
  } catch (e) {
    await dispose();
    throw e;
  }
}
void main();
