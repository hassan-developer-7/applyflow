const id = "[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}";
const allowed: Record<string, RegExp> = {
  GET: new RegExp(
    "^(auth/me|dashboard/stats|applications(/" + id + "(/analysis)?)?|skills)$",
    "i",
  ),
  POST: new RegExp(
    "^(auth/(register|login|logout)|applications(/" +
      id +
      "/analysis)?|skills)$",
    "i",
  ),
  PATCH: new RegExp("^(applications|skills)/" + id + "$", "i"),
  DELETE: new RegExp("^(applications|skills)/" + id + "$", "i"),
};
export async function forward(req: Request) {
  const url = new URL(req.url);
  const path = url.pathname.slice("/api/v1/".length);
  const headers = new Headers({ "Cache-Control": "private, no-store" });
  function error(status: number, code: string, message: string) {
    return Response.json({ error: { code, message } }, { status, headers });
  }
  if (!allowed[req.method]?.test(path))
    return error(404, "NOT_FOUND", "Record not found.");
  const outgoing = new Headers();
  const origin = req.headers.get("origin");
  if (
    req.method !== "GET" &&
    (!origin ||
      !(process.env.TRUSTED_ORIGINS ?? "http://localhost:3000")
        .split(",")
        .map((o) => o.trim())
        .includes(origin))
  )
    return error(403, "ORIGIN_NOT_ALLOWED", "Trusted origin required.");
  if (origin) outgoing.set("Origin", origin);
  const cookie = req.headers
    .get("cookie")
    ?.split(";")
    .map((s) => s.trim())
    .find((s) => s.startsWith("applyflow_session="));
  if (cookie) outgoing.set("Cookie", cookie);
  const type = req.headers.get("content-type");
  if (type) outgoing.set("Content-Type", type);
  try {
    const backend = new URL(process.env.API_ORIGIN ?? "http://127.0.0.1:3001");
    const body = req.body ? await req.arrayBuffer() : undefined;
    if (body && body.byteLength > 102400)
      return error(400, "VALIDATION_ERROR", "Request too large.");
    const response = await fetch(
      backend.origin + "/api/v1/" + path + url.search,
      {
        method: req.method,
        headers: outgoing,
        body: body?.byteLength ? body : undefined,
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(45000),
      },
    );
    for (const name of ["content-type", "retry-after"]) {
      const value = response.headers.get(name);
      if (value) headers.set(name, value);
    }
    for (const value of response.headers.getSetCookie())
      headers.append("Set-Cookie", value);
    return new Response(response.body, { status: response.status, headers });
  } catch {
    return error(
      503,
      "UNAVAILABLE",
      "The service is unavailable. Try again shortly.",
    );
  }
}
