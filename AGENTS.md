# Instructions for coding agents

## Scope and task execution

Read the issue, this file, and the relevant documents under [docs](docs/). Inspect the current branch and working tree before changing files. Preserve existing work and limit changes to the task. Use the [approved decisions](docs/DECISIONS.md) as the baseline. Verify open implementation and deployment items before claiming readiness. Update affected contracts and consumers together when implementing an approved change. Report verification results and any checks blocked by the environment.

## Architecture and coding standards

- Use pnpm workspaces with Next.js, React, TypeScript, and TanStack Query for the web app, and a NestJS REST modular monolith for the API.
- Keep browser HTTP calls behind the Next.js proxy. Keep validation, authorization, business rules, Prisma access, and provider credentials on the server. Keep NestJS controllers thin and put business logic in the owning module's service.
- Use strict TypeScript and validate external input at runtime. Use explicit DTOs and typed contracts at boundaries. Keep user-facing text in English.
- Use PostgreSQL, Prisma migrations, and UUID identifiers. Scope user-owned reads and writes to the authenticated user. Derive ownership from the verified identity.
- Persist one JobAnalysis per Application. Replace the previous result on successful re-analysis. Compute skill matching dynamically from the current skill profile and the stored requirements. Keep Gemini and the mock behind the same provider interface and output schema. Enforce database-backed single-flight analysis, atomic revision checks, and stale-result handling as documented. Keep provider calls outside database transactions.

## Security and verification

- Use the 60-minute JWT in an HttpOnly cookie and enforce exact trusted origins on unsafe requests. Clear cookies on origin-checked logout regardless of session validity. Keep JWTs out of browser storage and client-visible payloads. Use Argon2id and rate-limit authentication and analysis.
- Validate ownership for every application, skill, and analysis operation. Avoid returning internal exceptions, tokens, credentials, or raw provider output. Keep secrets server-side and out of Git.
- Run relevant lint, type, build, and test commands once defined. Cover invalid inputs, unauthenticated access, cross-user access, and failure paths when relevant. Persistence tests should use PostgreSQL to verify constraints and migrations. AI tests should use deterministic mock results and verify that failed re-analysis preserves the last successful result.
- Track unresolved Prisma download, PostgreSQL, and Gemini access separately. Follow the fallbacks in [Architecture](docs/ARCHITECTURE.md) and report the checks actually run.

## Git

Use a task branch, Conventional Commits, and peer-reviewed pull requests to `main`. Link PRs to GitHub issues. Treat branch rules as team conventions unless GitHub enforcement is verified. Never commit credentials or environment secrets. Do not push directly to `main` or merge without peer approval. Follow [Contributing](CONTRIBUTING.md) and honor any task-specific limits on commits, pushes, or external changes.
