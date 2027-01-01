import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { Client } from "pg";
import jwt from "jsonwebtoken";
import { createApp } from "../src/app";
import { configuration } from "../src/config";
import { Mock, Provider } from "../src/providers";

test("PostgreSQL and two independent NestJS instances", async (t) => {
  const url = new URL(
    process.env.TEST_DATABASE_URL ??
      "postgresql://applyflow:local-only@127.0.0.1:5433/applyflow",
  );
  assert.notEqual(url.href, process.env.DATABASE_URL);
  const schema = "test_" + randomUUID().replaceAll("-", "");
  const sql = new Client({ connectionString: url.href });
  await sql.connect();
  await sql.query("CREATE SCHEMA " + schema);
  t.after(async () => {
    try {
      await sql.query("DROP SCHEMA " + schema + " CASCADE");
    } finally {
      await sql.end();
    }
  });
  await sql.query("SET search_path TO " + schema);
  for (const dir of readdirSync("prisma/migrations", { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .sort((a, b) => a.name.localeCompare(b.name))) {
    await sql.query(
      readFileSync("prisma/migrations/" + dir.name + "/migration.sql", "utf8"),
    );
  }
  url.searchParams.set("schema", schema);
  const origin = "http://localhost:3000";
  const config = configuration({
    DATABASE_URL: url.href,
    JWT_SECRET: randomUUID(),
    TRUSTED_ORIGINS: origin,
  });
  const mock = new Mock();
  let provider: Provider = mock;
  const first = await createApp(
    config,
    { analyze: (s, signal) => provider.analyze(s, signal) },
    2000,
  );
  const second = await createApp(config);
  await Promise.all([
    first.listen(0, "127.0.0.1"),
    second.listen(0, "127.0.0.1"),
  ]);
  t.after(async () => {
    await Promise.all([first.close(), second.close()]);
  });
  const base = (await first.getUrl()) + "/api/v1",
    other = (await second.getUrl()) + "/api/v1";
  async function request(
    path: string,
    method = "GET",
    cookie = "",
    data?: unknown,
    server = base,
    source = origin,
  ) {
    const res = await fetch(server + path, {
      method,
      headers: {
        cookie,
        ...(source ? { origin: source } : {}),
        ...(data !== undefined ? { "content-type": "application/json" } : {}),
      },
      body: JSON.stringify(data),
    });
    assert.equal(res.headers.get("cache-control"), "no-store");
    const body = res.status === 204 ? null : await res.json();
    return {
      status: res.status,
      body,
      headers: res.headers,
      cookie: res.headers.get("set-cookie")?.split(";")[0] ?? "",
    };
  }
  type Result = Awaited<ReturnType<typeof request>>;
  function check(r: Result, status: number, code?: string) {
    assert.equal(r.status, status, JSON.stringify(r.body));
    if (code) assert.equal(r.body.error.code, code);
    return r.body;
  }
  const credentials = {
    email: " Alex@EXAMPLE.test ",
    password: "passphrase12345",
  };
  const alice = await request("/auth/register", "POST", "", credentials);
  const user = check(alice, 201);
  const a = alice.cookie;
  const b = (
    await request("/auth/register", "POST", "", {
      ...credentials,
      email: "bob@example.test",
    })
  ).cookie;
  assert.ok(a && b);
  await t.test(
    "credentials, cookie lifetime, session, origins and logout",
    async () => {
      assert.deepEqual(user, { id: user.id, email: "alex@example.test" });
      for (const flag of ["HttpOnly", "Max-Age=3600", "SameSite=Lax", "Path=/"])
        assert.ok(alice.headers.get("set-cookie")?.includes(flag));
      assert.match(
        (
          await sql.query('SELECT "passwordHash" FROM "User" WHERE id=$1', [
            user.id,
          ])
        ).rows[0].passwordHash,
        /^\$argon2id\$/,
      );
      check(
        await request("/auth/register", "POST", "", credentials),
        409,
        "EMAIL_IN_USE",
      );
      check(
        await request("/auth/login", "POST", "", {
          ...credentials,
          password: "wrong",
        }),
        401,
        "INVALID_CREDENTIALS",
      );
      check(await request("/auth/login", "POST", "", credentials), 200);
      check(
        await request("/auth/register", "POST", "", {
          ...credentials,
          password: "short",
        }),
        400,
      );
      check(
        await request("/auth/login", "POST", "", credentials, base, ""),
        403,
        "ORIGIN_NOT_ALLOWED",
      );
      check(
        await request(
          "/auth/logout",
          "POST",
          a,
          undefined,
          base,
          origin + ".evil",
        ),
        403,
      );
      assert.deepEqual(check(await request("/auth/me", "GET", a), 200), user);
      const expired =
        "applyflow_session=" +
        jwt.sign({}, config.JWT_SECRET, { subject: user.id, expiresIn: -1 });
      for (const bad of ["", expired, "applyflow_session=bad"]) {
        check(await request("/auth/me", "GET", bad), 401, "UNAUTHENTICATED");
        const out = await request("/auth/logout", "POST", bad);
        check(out, 204);
        assert.ok(
          out.headers.get("set-cookie")?.startsWith("applyflow_session=;"),
        );
      }
      check(await request("/auth/logout", "POST", a), 204);
    },
  );
  const apps = "/applications",
    stats = "/dashboard/stats",
    skills = "/skills";
  const data = {
    company: " ACME ",
    jobTitle: "Developer",
    appliedOn: "2024-02-29",
  };
  const app = check(await request(apps, "POST", a, data), 201);
  const path = apps + "/" + app.id,
    analysis = path + "/analysis";
  await t.test(
    "CRUD, calendar dates, strict fields, stable pagination and dashboard",
    async () => {
      check(
        await request(path, "PATCH", a, { jobDescription: "bad\0text" }),
        400,
      );
      assert.equal(app.company, "ACME");
      assert.equal(app.appliedOn, data.appliedOn);
      assert.equal(app.status, "SAVED");
      assert.equal(app.jobDescription, null);
      for (const bad of [
        { userId: user.id },
        { appliedOn: "2023-02-29" },
        { company: " " },
        { status: "NEW" },
        { jobDescription: " " },
      ])
        check(
          await request(apps, "POST", a, { ...data, ...bad }),
          400,
          "VALIDATION_ERROR",
        );
      for (const q of ["page=0", "pageSize=101", "status=OTHER", "userId=1"])
        check(await request(apps + "?" + q, "GET", a), 400);
      check(await request(stats + "?extra=1", "GET", a), 400);
      check(await request(path, "PATCH", a, {}), 400);
      check(await request(apps + "/invalid", "GET", a), 400);
      const edit = check(
        await request(path, "PATCH", a, { status: "APPLIED", appliedOn: null }),
        200,
      );
      assert.equal(edit.appliedOn, null);
      assert.equal(edit.company, "ACME");
      assert.deepEqual(check(await request(path, "GET", a), 200), edit);
      const next = check(await request(apps, "POST", a, data), 201);
      await sql.query('UPDATE "Application" SET "createdAt"=now()');
      const ids = [next.id, app.id].sort().reverse();
      for (const page of [1, 2]) {
        const list = check(
          await request(apps + "?pageSize=1&page=" + page, "GET", a),
          200,
        );
        assert.equal(list.items[0].id, ids[page - 1]);
        assert.equal(list.total, 2);
      }
      assert.equal(
        check(await request(apps + "?status=SAVED", "GET", a), 200).total,
        1,
      );
      assert.deepEqual(check(await request(stats, "GET", a), 200), {
        total: 2,
        byStatus: {
          SAVED: 1,
          APPLIED: 1,
          INTERVIEWING: 0,
          OFFER: 0,
          REJECTED: 0,
          WITHDRAWN: 0,
        },
      });
      check(await request(apps + "/" + next.id, "DELETE", a), 204);
    },
  );
  const skill = check(
    await request(skills, "POST", a, { name: " React " }),
    201,
  );
  const skillPath = skills + "/" + skill.id;
  await t.test(
    "skill normalization, per-user uniqueness and ownership isolation",
    async () => {
      check(
        await request(skills, "POST", a, { name: "ＲEACT" }),
        409,
        "SKILL_ALREADY_EXISTS",
      );
      check(await request(skills, "POST", b, { name: "React" }), 201);
      assert.deepEqual(check(await request(skills, "GET", a), 200).items, [
        skill,
      ]);
      for (const p of [apps, stats, skills, analysis])
        check(await request(p), 401);
      for (const p of [path, analysis])
        check(await request(p, "GET", b), 404, "NOT_FOUND");
      for (const p of [path, skillPath]) {
        check(
          await request(p, "PATCH", b, p === path ? data : { name: "CSS" }),
          404,
          "NOT_FOUND",
        );
        check(await request(p, "DELETE", b), 404, "NOT_FOUND");
      }
      check(await request(analysis, "POST", b), 404, "NOT_FOUND");
      for (const p of [apps, stats])
        assert.equal(check(await request(p, "GET", b), 200).total, 0);
    },
  );
  const read = async () => check(await request(analysis, "GET", a), 200);
  const edit = async (jobDescription: string | null) =>
    check(await request(path, "PATCH", a, { jobDescription }), 200);
  const analyze = (server = base) =>
    request(analysis, "POST", a, undefined, server);
  await t.test(
    "analysis matching, replacement, failure preservation and revisions",
    async () => {
      check(await request(analysis, "GET", a), 404, "ANALYSIS_NOT_FOUND");
      assert.ok(check(await analyze(), 400).error.fields.jobDescription);
      const saved = await edit("React and TypeScript");
      const result = check(await analyze(), 200);
      assert.deepEqual(result.matchedSkills, ["React"]);
      assert.deepEqual(result.missingSkills, ["TypeScript"]);
      assert.equal(
        check(await request(path, "GET", a), 200).updatedAt,
        saved.updatedAt,
      );
      check(await request(skillPath, "PATCH", a, { name: "TypeScript" }), 200);
      assert.deepEqual((await read()).matchedSkills, ["TypeScript"]);
      check(await request(skillPath, "DELETE", a), 204);
      assert.deepEqual((await read()).matchedSkills, []);
      await edit(" React and TypeScript ");
      assert.equal((await read()).isStale, false);
      await edit(null);
      assert.equal((await read()).isStale, true);
      await edit("Python");
      const prior = await read();
      for (const bad of [
        { analyze: async () => ({ summary: "" }) },
        {
          analyze: async () => {
            throw Error("private");
          },
        },
      ]) {
        provider = bad;
        check(await analyze(), 502, "ANALYSIS_PROVIDER_ERROR");
        assert.deepEqual(await read(), prior);
      }
      provider = { analyze: () => new Promise(() => {}) };
      check(await analyze(), 504, "ANALYSIS_TIMEOUT");
      assert.deepEqual(await read(), prior);
      provider = mock;
      const replaced = check(await analyze(), 200);
      assert.equal(replaced.id, result.id);
      assert.equal(replaced.isStale, false);
      assert.deepEqual(replaced.requiredSkills, ["Python"]);
    },
  );
  await t.test("database constraints", async () => {
    for (const query of [
      'DELETE FROM "User" WHERE id IN (SELECT "userId" FROM "Application")',
      'UPDATE "Application" SET "descriptionRevision"=-1',
      'UPDATE "Application" SET "analysisLeaseToken"=gen_random_uuid()',
      'INSERT INTO "JobAnalysis" SELECT gen_random_uuid(),"applicationId",summary,"requiredSkills","analyzedDescriptionRevision","analyzedAt" FROM "JobAnalysis"',
    ]) {
      await assert.rejects(sql.query(query), {
        code: query.startsWith("DELETE")
          ? "23503"
          : query.startsWith("INSERT")
            ? "23505"
            : "23514",
      });
    }
  });
  async function race(whileRunning: () => Promise<void>, failure = false) {
    const started = Promise.withResolvers<void>(),
      release = Promise.withResolvers<void>();
    provider = {
      analyze: async () => {
        started.resolve();
        await release.promise;
        if (failure) throw Error("private");
        return { summary: "late", requiredSkills: [] };
      },
    };
    const pending = analyze();
    await Promise.race([
      started.promise,
      pending.then((r) => assert.fail(JSON.stringify(r.body))),
    ]);
    try {
      await whileRunning();
    } finally {
      release.resolve();
      provider = mock;
    }
    return pending;
  }
  await t.test(
    "multi-instance overlap, lease recovery and fencing",
    async () => {
      const late = await race(async () => {
        check(await analyze(other), 409, "ANALYSIS_IN_PROGRESS");
        await sql.query(
          'UPDATE "Application" SET "analysisLeaseExpiresAt"=now()-interval \'1 minute\'',
        );
        check(await analyze(other), 200);
      });
      check(late, 409, "ANALYSIS_IN_PROGRESS");
      assert.notEqual((await read()).summary, "late");
    },
  );
  await t.test(
    "revision and deletion races take precedence over provider errors",
    async () => {
      check(
        await race(async () => {
          await edit("React");
        }),
        409,
        "APPLICATION_CHANGED",
      );
      check(
        await race(async () => {
          await edit("SQL");
        }, true),
        409,
        "APPLICATION_CHANGED",
      );
      assert.equal((await read()).isStale, true);
      check(
        await race(async () => {
          check(await request(path, "DELETE", a), 204);
        }),
        404,
        "NOT_FOUND",
      );
      assert.equal(
        (await sql.query('SELECT * FROM "JobAnalysis"')).rowCount,
        0,
      );
      check(await request(path, "GET", a), 404);
    },
  );
  await t.test(
    "analysis and credential limits return retry information",
    async () => {
      for (const [p, body, n] of [
        [analysis, undefined, 11],
        ["/auth/login", {}, 21],
      ] as const) {
        for (let i = 0; i < n; i++) {
          const response = await request(p, "POST", a, body, other);
          if (response.status === 429) {
            check(response, 429, "RATE_LIMITED");
            assert.ok(Number(response.headers.get("retry-after")) > 0);
            break;
          }
          assert.ok(i < n - 1);
        }
      }
    },
  );
});
