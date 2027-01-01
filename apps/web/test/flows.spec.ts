import { test, expect, Page } from "@playwright/test";
const id = "17d50d7f-9fbe-41c4-8e95-7c5e0bb168e6";
const user = { id, email: "alex@example.test" };
const job = {
  id,
  company: "Example Studio",
  jobTitle: "Designer",
  status: "APPLIED",
  appliedOn: "2024-02-29",
  jobDescription: "React",
  createdAt: "2026-01-01T10:00:00Z",
  updatedAt: "2026-01-01T10:00:00Z",
};
const result = {
  id,
  applicationId: id,
  summary: "Build interfaces",
  requiredSkills: ["React"],
  matchedSkills: [],
  missingSkills: ["React"],
  isStale: true,
  analyzedAt: job.createdAt,
};
function err(code: string, message = code) {
  return { error: { code, message } };
}
async function fixture(page: Page, logged = true) {
  await page.route("**/api/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname.slice(8);
    const data: Record<string, unknown> = {
      "auth/me": user,
      ["applications/" + id]: job,
      skills: { items: [] },
      ["applications/" + id + "/analysis"]: result,
    };
    if (path === "auth/me" && !logged)
      return route.fulfill({ status: 401, json: err("UNAUTHENTICATED") });
    if (path === "auth/logout") return route.fulfill({ status: 204 });
    return route.fulfill({
      status: data[path] ? 200 : 404,
      json: data[path] ?? err("NOT_FOUND"),
    });
  });
}
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
async function credentials(page: Page, email: string) {
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("test-password-123");
}
test("protected navigation, keyboard sign-in and invalid credentials", async ({
  page,
}) => {
  await fixture(page, false);
  await page.route("**/auth/login", (r) =>
    r.fulfill({
      status: 401,
      json: err("INVALID_CREDENTIALS", "Invalid credentials"),
    }),
  );
  await page.goto("/skills");
  await expect(page).toHaveURL(/login$/);
  await credentials(page, user.email);
  await page.getByLabel("Password", { exact: true }).press("Enter");
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "Invalid credentials",
  );
  await expect(page.getByLabel("Email address")).toHaveValue(user.email);
});
test("registration validation and password visibility", async ({ page }) => {
  await fixture(page, false);
  await page.goto("/register");
  await credentials(page, user.email);
  await button(page, "Show password").click();
  const field = page.getByLabel("Password", { exact: true });
  await expect(field).toHaveAttribute("type", "text");
  await field.fill("short");
  await button(page, "Create account").click();
  await expect(field).toBeFocused();
});
test("session loss clears protected content", async ({ page }) => {
  await fixture(page);
  await page.route("**/api/v1/skills", (r) =>
    r.fulfill({ status: 401, json: err("UNAUTHENTICATED") }),
  );
  await page.goto("/skills");
  await expect(page).toHaveURL(/login$/);
  await expect(page.getByRole("navigation")).toHaveCount(0);
});
test("application pagination and filters use independent query keys", async ({
  page,
}) => {
  await fixture(page);
  await page.route("**/applications?*", (r) => {
    const q = new URL(r.request().url()).searchParams;
    const filtered = q.has("status"),
      n = Number(q.get("page"));
    return r.fulfill({
      json: {
        page: n,
        pageSize: 10,
        total: filtered ? 0 : 11,
        items: filtered ? [] : [{ ...job, jobTitle: "Role " + n }],
      },
    });
  });
  await page.goto("/applications");
  await expect(page.getByText("Feb 29, 2024")).toBeVisible();
  await button(page, "Next").click();
  await expect(page.getByText("Role 2")).toBeVisible();
  await page.getByLabel("Filter by status").selectOption("OFFER");
  await expect(page.getByText(/No applications match/)).toBeVisible();
  await button(page, "Clear filter").click();
  await expect(page.getByText("Role 1")).toBeVisible();
});
test("create form preserves values and focuses server field error", async ({
  page,
}) => {
  await fixture(page);
  await page.route("**/api/v1/applications", (r) =>
    r.fulfill({
      status: 400,
      json: {
        error: {
          code: "VALIDATION_ERROR",
          message: "Check fields",
          fields: { company: ["Invalid company"] },
        },
      },
    }),
  );
  await page.goto("/applications/new");
  await page.getByLabel("Company").fill("Example");
  await page.getByLabel("Job title").fill("Developer");
  await button(page, "Save application").click();
  await expect(page.getByText("Invalid company")).toBeVisible();
  await expect(page.getByLabel("Company")).toBeFocused();
  await expect(page.getByLabel("Job title")).toHaveValue("Developer");
});
test("skill duplicate stays editable on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 720 });
  await fixture(page);
  await page.route("**/api/v1/skills", (r) =>
    r.request().method() === "POST"
      ? r.fulfill({
          status: 409,
          json: err("SKILL_ALREADY_EXISTS", "Duplicate"),
        })
      : r.fallback(),
  );
  await page.goto("/skills");
  await page.getByLabel("Skill name").fill("React");
  await button(page, "Add skill").click();
  await expect(page.getByText(/already in your profile/)).toBeVisible();
  await expect(page.getByLabel("Skill name")).toHaveValue("React");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(375);
});
test("failed re-analysis retains stale result while waiting and after failure", async ({
  page,
}) => {
  await fixture(page);
  const gate = Promise.withResolvers<void>();
  await page.route("**/analysis", async (r) => {
    if (r.request().method() === "GET") return r.fallback();
    await gate.promise;
    await r.fulfill({
      status: 502,
      json: err("ANALYSIS_PROVIDER_ERROR", "Provider unavailable"),
    });
  });
  await page.goto("/applications/" + id);
  await expect(page.getByText(/description changed/)).toBeVisible();
  await button(page, "Re-analyze").click();
  await expect(button(page, "Analyzing…")).toBeDisabled();
  await expect(page.getByText("Build interfaces")).toBeVisible();
  gate.resolve();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "Provider unavailable",
  );
  await expect(page.getByText("Build interfaces")).toBeVisible();
});
test("overlap offers a manual refresh and revision conflict reloads details", async ({
  page,
}) => {
  await fixture(page);
  let changed = false;
  await page.route("**/api/v1/applications/" + id, (r) =>
    r.fulfill({ json: { ...job, jobTitle: changed ? "Changed" : "Original" } }),
  );
  await page.route("**/analysis", (r) =>
    r.request().method() === "GET"
      ? r.fallback()
      : r.fulfill({
          status: 409,
          json: err(changed ? "APPLICATION_CHANGED" : "ANALYSIS_IN_PROGRESS"),
        }),
  );
  await page.goto("/applications/" + id);
  await button(page, "Re-analyze").click();
  await button(page, "Refresh results").click();
  changed = true;
  await button(page, "Re-analyze").click();
  await expect(page.getByRole("heading", { name: "Changed" })).toBeVisible();
});
test("foreign application fails closed", async ({ page }) => {
  await fixture(page);
  await page.goto("/applications/00000000-0000-4000-8000-000000000000");
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "NOT_FOUND",
  );
  await expect(button(page, "Edit")).toHaveCount(0);
});
test("real proxy, HttpOnly cookie, application CRUD, matching, logout and account isolation", async ({
  page,
  context,
}) => {
  test.setTimeout(300000);
  await page.goto("/");
  await expect(page).toHaveURL(/login$/);
  await page.getByText("Create an account").click();
  await expect(
    page.getByRole("heading", { name: "Create your account" }),
  ).toBeVisible();
  await credentials(page, user.email);
  await button(page, "Create account").click();
  await expect(page.getByText("No applications yet")).toBeVisible();
  expect(
    (await context.cookies()).find((c) => c.name === "applyflow_session")
      ?.httpOnly,
  ).toBe(true);
  await page.getByText("New application", { exact: true }).click();
  await page.getByLabel("Company").fill(job.company);
  await page.getByLabel("Job title").fill(job.jobTitle);
  await page.getByLabel("Date applied").fill(job.appliedOn);
  await page.getByLabel("Job description").fill("React and TypeScript");
  await button(page, "Save application").click();
  await button(page, "Analyze").click();
  await expect(page.locator(".Missing")).toHaveCount(2);
  const saved = page.url();
  await page.getByText("Manage skills", { exact: false }).click();
  await page.getByLabel("Skill name").fill("SQL");
  await button(page, "Add skill").click();
  await button(page, "Rename SQL").click();
  await page.getByLabel("Rename skill").fill("React");
  await button(page, "Save").click();
  await expect(button(page, "Rename React")).toBeVisible();
  await page
    .getByRole("link", { name: "Applications", exact: true })
    .first()
    .click();
  await page.getByRole("link").filter({ hasText: job.company }).click();
  await expect(page.locator(".Matched")).toHaveText("React");
  await button(page, "Edit").click();
  await page.getByLabel("Job description").fill("Python");
  await page.getByLabel("Status", { exact: true }).selectOption("OFFER");
  await button(page, "Save changes").click();
  await expect(page.getByText(/description changed/)).toBeVisible();
  await button(page, "Re-analyze").click();
  await expect(page.locator(".Missing")).toHaveText("Python");
  await page.getByRole("link", { name: "Dashboard", exact: true }).click();
  await expect(
    page.locator(".counts>div").filter({ hasText: "Offer" }).locator("b"),
  ).toHaveText("1");
  await button(page, "Sign out").click();
  await expect(page).toHaveURL(/login$/);
  expect(
    (await context.cookies()).some((c) => c.name === "applyflow_session"),
  ).toBe(false);
  await page.getByText("Create an account").click();
  await expect(
    page.getByRole("heading", { name: "Create your account" }),
  ).toBeVisible();
  await credentials(page, "bob@example.test");
  await button(page, "Create account").click();
  await expect(page.getByText("No applications yet")).toBeVisible();
  await page.goto(saved);
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Record not found",
  );
  await button(page, "Sign out").click();
  await credentials(page, user.email);
  await button(page, "Sign in").click();
  await page.getByRole("link").filter({ hasText: job.company }).click();
  page.once("dialog", (d) => d.accept());
  await button(page, "Delete").click();
  await expect(page.getByText("No applications yet")).toBeVisible();
});
test("fixture CRUD sends only changed fields and requires delete confirmation", async ({
  page,
}) => {
  await fixture(page);
  let record: typeof job | null = null;
  let patch: unknown;
  await page.route("**/api/v1/applications**", async (route) => {
    const req = route.request();
    if (req.url().endsWith("/analysis"))
      return route.fulfill({ status: 404, json: err("ANALYSIS_NOT_FOUND") });
    if (req.method() === "POST") {
      record = { ...job, ...req.postDataJSON() };
      return route.fulfill({ status: 201, json: record });
    }
    if (req.method() === "PATCH") {
      patch = req.postDataJSON();
      record = { ...record, ...req.postDataJSON() };
      return route.fulfill({ json: record });
    }
    if (req.method() === "DELETE") {
      record = null;
      return route.fulfill({ status: 204 });
    }
    if (req.url().endsWith(id)) return route.fulfill({ json: record });
    return route.fulfill({
      json: {
        page: 1,
        pageSize: 10,
        items: record ? [record] : [],
        total: record ? 1 : 0,
      },
    });
  });
  await page.goto("/applications/new");
  await page.getByLabel("Company").fill(job.company);
  await page.getByLabel("Job title").fill(job.jobTitle);
  await button(page, "Save application").click();
  await expect(button(page, "Analyze")).toBeDisabled();
  await button(page, "Edit").click();
  await page.getByLabel("Job title").fill("Manager");
  await button(page, "Save changes").click();
  await expect(page.getByRole("heading", { name: "Manager" })).toBeVisible();
  expect(patch).toEqual({ jobTitle: "Manager" });
  page.once("dialog", (d) => d.dismiss());
  await button(page, "Delete").click();
  expect(record).toBeTruthy();
  page.once("dialog", (d) => d.accept());
  await button(page, "Delete").click();
  await expect(page.getByText("No applications yet")).toBeVisible();
  expect(record).toBeNull();
});
