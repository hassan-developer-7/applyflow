import { createApp } from "./app";
import { configuration } from "./config";
async function main() {
  const app = await createApp(configuration(process.env));
  await app.listen(
    Number(process.env.PORT ?? 3001),
    process.env.HOST ?? "127.0.0.1",
  );
}
main().catch(() => {
  console.error("API startup failed. Check server configuration.");
  process.exitCode = 1;
});
