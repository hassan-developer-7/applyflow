import test from "node:test";
import assert from "node:assert/strict";
import { dateOnly, request, ApiError } from "../src/lib/api";
import { forward } from "../src/lib/proxy";
test("calendar dates retain their UTC day", () =>
  assert.equal(dateOnly("2024-02-29"), "Feb 29, 2024"));
test("client handles 204 and structured validation errors", async (t) => {
  const mock = t.mock.method(
    globalThis,
    "fetch",
    async () => new Response(null, { status: 204 }),
  );
  assert.equal(await request("auth/logout", "POST"), undefined);
  mock.mock.mockImplementation(async () =>
    Response.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Check fields",
          fields: { company: ["Required"] },
        },
      },
      { status: 400 },
    ),
  );
  await assert.rejects(
    request("applications"),
    (e: unknown) =>
      e instanceof ApiError && e.fields?.company[0] === "Required",
  );
});
test("proxy restricts routes, methods and origins before contacting API", async () => {
  for (const [path, method, code] of [
    ["users", "GET", 404],
    ["auth/me", "DELETE", 404],
    ["auth/logout", "POST", 403],
  ] as const) {
    const result = await forward(
      new Request("https://site.test/api/v1/" + path, {
        method,
        headers: { origin: "https://untrusted.invalid" },
      }),
    );
    assert.equal(result.status, code);
    assert.match(result.headers.get("cache-control")!, /no-store/);
  }
});
test("proxy forwards session only and preserves separate Set-Cookie headers", async (t) => {
  const origin = "https://site.test";
  process.env.TRUSTED_ORIGINS = origin;
  process.env.API_ORIGIN = "http://api:3001";
  let received: Request | undefined;
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    received = new Request(url, init);
    return new Response(null, {
      status: 204,
      headers: [
        ["Set-Cookie", "a=1; HttpOnly"],
        ["Set-Cookie", "b=2; HttpOnly"],
      ],
    });
  });
  const response = await forward(
    new Request(origin + "/api/v1/auth/logout", {
      method: "POST",
      headers: {
        origin,
        cookie: "x=y; applyflow_session=abc",
        "x-forwarded-host": "evil",
      },
    }),
  );
  assert.equal(received?.url, "http://api:3001/api/v1/auth/logout");
  assert.equal(received?.headers.get("cookie"), "applyflow_session=abc");
  assert.equal(received?.headers.get("origin"), origin);
  assert.equal(received?.headers.has("x-forwarded-host"), false);
  assert.equal(response.headers.getSetCookie().length, 2);
});
