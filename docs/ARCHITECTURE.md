# Architecture

## Approved decisions

ApplyFlow uses a pnpm monorepo, a Next.js web app, a NestJS REST modular monolith, and PostgreSQL through Prisma. Browser authentication uses JWT in HttpOnly cookies through a Next.js proxy. Gemini and a development/test mock implement the AI integration. User-owned records use UUIDs and strict user-level authorization. Option B stores one analysis per application, replaces that analysis on successful re-analysis, and computes matching dynamically.

```mermaid
flowchart LR
    Browser[Browser] --> Web[Next.js web app and API proxy]
    Web --> API[NestJS REST API]
    API --> DB[(PostgreSQL via Prisma)]
    API --> Provider[Analysis provider interface]
    Provider --> Gemini[Gemini]
    Provider --> Mock[Deterministic mock]
```

## Module boundaries and layout

| Location or module | Responsibility |
| --- | --- |
| `apps/web` | Pages, components, TanStack Query, same-origin HTTP proxy |
| `apps/api` | REST controllers, DTOs, services, provider adapters, Prisma schema and migrations |
| Auth and Users | Credentials, session issuance and verification, user identity |
| Applications | Application lifecycle and owner-scoped access |
| Skills | Skill profile and normalization |
| Dashboard | Owner-scoped aggregate queries |
| Analysis | Obtain an owned application, call the provider, validate and persist results, compute matches using Skills |
| `docs` | Requirements, architecture, approved decisions, and shared contract |

Use module service interfaces for cross-module operations. Pin compatible tools and define shared commands in SH-03. Exact module names and versions are implementation choices.

## Authentication flow

```mermaid
sequenceDiagram
    participant B as Browser
    participant W as Next.js proxy
    participant A as NestJS API
    B->>W: POST /api/v1/auth/login
    W->>A: Forward credentials
    A->>A: Verify password and issue JWT
    A-->>W: Profile and Set-Cookie
    W-->>B: Forward profile and Set-Cookie
    B->>W: Protected request with session cookie
    W->>A: Forward session cookie
    A->>A: Validate JWT and scope operation to subject
    A-->>B: Return response through proxy
```

Use a host-only HttpOnly session cookie over HTTPS with a fixed 60-minute JWT lifetime. The API validates signature, expiration, and subject on protected routes. Logout clears the cookie with the same scope even when the session is missing, invalid, or expired. It still requires a trusted origin. A previously copied JWT remains usable until expiration.

Prefer a private NestJS backend. The Next.js proxy uses a fixed server-configured backend origin and forwards only intended paths and methods, the session cookie, and relevant request headers. Forward response cookie headers intact, preserving individual Set-Cookie values. Strip untrusted client-supplied forwarding headers and set any needed forwarding metadata from trusted configuration. Compare the browser Origin to an exact allowlist of scheme, host, and port for unsafe methods, including registration, login, and logout. Reject missing or untrusted origins. If direct browser access to the API is approved, enforce equivalent protections there. Authentication and user-data responses, including errors, use `Cache-Control: no-store`. Keep tokens and provider data out of client-visible logs and payloads.

## Analysis lifecycle and concurrency

1. **Acquire.** Check session, ownership, and rate limits. In a short transaction, lock the owned application row. If it is absent return 404 `NOT_FOUND`. If it has an unexpired lease return 409 `ANALYSIS_IN_PROGRESS`. Require a nonempty saved description. Set a new random lease token and expiration using the database clock, then capture the description and its revision. Commit before calling the provider.
2. **Run.** Call the configured Gemini or deterministic mock provider outside any database transaction. Send Gemini only the necessary description data. Treat descriptions and model output as untrusted. Apply the same output schema to both providers. The provider timeout is provisionally 30 seconds. Set a total execution deadline that includes validation and persistence, and an expiring lease with a safety margin beyond that deadline. Verify the deadline and lease duration against the actual host, proxy, and provider before production.
3. **Finalize.** In a short transaction, lock and re-read the application row. Return 404 `NOT_FOUND` if it was deleted, or 409 `APPLICATION_CHANGED` if the revision changed. Verify the token still matches and the lease is unexpired. If the lease has been lost, reject the write with 409 `ANALYSIS_IN_PROGRESS`. On valid output, atomically upsert by application UUID, preserving the existing analysis UUID and recording the captured revision. Clear the matching lease in the same commit. For a provider failure, apply the same existence and revision checks before reporting 502 or 504. The previous analysis stays intact.
4. **Release and recover.** On handled failure, clear only the matching lease token in cleanup. If the process crashes or cleanup fails, the lease becomes reclaimable after expiration by database time. Token checks fence out late workers, including one that resumes after expiration. Stop local work at the execution deadline and cancel the provider request when supported. An upstream provider may still finish a canceled call. Its result cannot update the analysis after the lease is lost.
5. **Read.** Return the last successful analysis and compute `isStale` from its recorded revision versus the current description revision. Compute matches from current skills on each read. A description edit keeps the prior analysis visible and prompts re-analysis. Skill edits require no provider call.

The database serializes acquisition across backend instances. Verify overlapping requests, expiry and recovery, lost-token safety, description edit and deletion races, and successful replacement in multi-instance PostgreSQL tests.

## Cloud development constraints

| Potential constraint | Development and validation strategy |
| --- | --- |
| Prisma binary downloads | Pin Prisma and verify generation with the chosen Linux runtime. If the relevant download is denied, identify its actual hostname and request a narrowly scoped environment allowlist addition. Use normal package and artifact integrity checks. |
| PostgreSQL availability | Verify a workspace-managed PostgreSQL instance or approved external test database before implementing database-backed checks. Apply migrations against a disposable PostgreSQL database and test constraints and ownership there. Frontend fixtures and backend unit tests can proceed independently. |
| Live Gemini API access | Use deterministic mock mode for local development and CI. Make live smoke testing opt-in after endpoint access and server-side credentials are verified. Store credentials in environment settings. |

These constraints were reported previously. This documentation task did not verify download, database, or live provider access.
