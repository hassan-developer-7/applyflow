import test from "node:test";
import assert from "node:assert/strict";
import { normalize, skillName } from "../src/skills";
import { Gemini, Mock, output, run } from "../src/providers";
import { configuration } from "../src/config";

test("NFKC, Unicode whitespace, case and code point bounds", () => {
  assert.equal(normalize(" ＮＯＤＥ\u0085  JS "), "node js");
  assert.ok(skillName.safeParse("😀".repeat(80)).success);
  assert.ok(!skillName.safeParse("😀".repeat(81)).success);
  assert.ok(!skillName.safeParse("   ").success);
});
test("provider validation and first display name retained", () => {
  const data = {
    summary: " ok ",
    requiredSkills: [" React ", "Ｒeact", "SQL"],
  };
  assert.deepEqual(output.parse(data), {
    summary: "ok",
    requiredSkills: ["React", "SQL"],
  });
  for (const bad of [
    { summary: " " },
    { summary: "a".repeat(2001) },
    { requiredSkills: Array(51).fill("React") },
    { requiredSkills: [" "] },
    { extra: 1 },
  ]) {
    assert.equal(output.safeParse({ ...data, ...bad }).success, false);
  }
});
test("mock is deterministic and provider deadlines cancel stalled work", async () => {
  const provider = new Mock();
  assert.deepEqual(
    await provider.analyze("React"),
    await provider.analyze("React"),
  );
  let aborted = false;
  const pending = run(
    {
      analyze: (_, signal) =>
        new Promise(() =>
          signal.addEventListener("abort", () => {
            aborted = true;
          }),
        ),
    },
    "text",
    10,
  );
  assert.deepEqual(await pending, { failure: "timeout" });
  assert.ok(aborted);
  assert.deepEqual(await run({ analyze: async () => ({}) }, "text", 50), {
    failure: "provider",
  });
});
test("Gemini sends only the input description and parses structured responses offline", async (t) => {
  const result = { summary: "Developer", requiredSkills: ["React"] };
  t.mock.method(
    globalThis,
    "fetch",
    async (_url: string, options: RequestInit) => {
      const data = JSON.parse(String(options.body));
      assert.deepEqual(data.contents, [
        { role: "user", parts: [{ text: "React" }] },
      ]);
      return Response.json({
        candidates: [
          { content: { parts: [{ text: JSON.stringify(result) }] } },
        ],
      });
    },
  );
  assert.deepEqual(await run(new Gemini("test", "model"), "React", 1000), {
    data: result,
  });
});
test("configuration requires secrets, exact origins and secure production cookies", () => {
  const env = {
    JWT_SECRET: "x".repeat(32),
    TRUSTED_ORIGINS: "https://example.test",
    DATABASE_URL: "postgresql://localhost/db",
  };
  assert.ok(configuration(env).secure);
  for (const change of [
    { JWT_SECRET: "" },
    { TRUSTED_ORIGINS: "https://example.test/path" },
    { AI_PROVIDER: "gemini" },
    { NODE_ENV: "production", TRUSTED_ORIGINS: "http://localhost" },
  ])
    assert.throws(() => configuration({ ...env, ...change }));
});
