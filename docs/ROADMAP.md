# Implementation roadmap

This is a proposed GitHub Project backlog. Effort is estimated in developer days for the assigned owner and excludes waiting for review or external access. P0 means highest execution priority and P1 means standard MVP priority. Both are required when listed as dependencies. Dependencies and owner availability determine the critical path. Dependencies must be satisfied before a task moves to Ready. Shared tasks have an accountable owner and a peer reviewer.

## Project statuses

| Status | When to use it |
| --- | --- |
| Backlog | Scope, review, or dependencies remain open |
| Ready | Scope and acceptance criteria are agreed and dependencies are satisfied |
| In progress | The owner has started implementation |
| In review | A PR or agreed review artifact is ready for the peer |
| Done | Acceptance criteria are met and the reviewed deliverable is merged or accepted |

## Phases

1. **Foundation** — review the contract, verify test prerequisites, and prepare the workspace.
2. **Core workflow** — develop authentication, applications, skills, and dashboard in parallel using the approved contract.
3. **Analysis and integration** — add analysis, run end-to-end tests, and resolve or record release blockers.

## Shared

| ID | Phase | Title | Owner | Priority | Dependencies | Description | Acceptance criteria | Effort |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| SH-01 | 1 | Review foundation and freeze MVP contract | Hassan | P0 | Owner-approved foundation | Review the approved API, data model, and fixtures with the Frontend Developer. Her review is pending. | Record approval from both developers after the frontend review, covering routes, lifecycle, session behavior, ownership, fixtures, and analysis. Track remaining verification with owners and due points. | 1 day |
| SH-02 | 1 | Verify workspace prerequisites | Hassan | P0 | None | Verify compatible tool versions, Prisma download path, and a disposable PostgreSQL target. Record mock and live-provider requirements. | Prisma generation and disposable PostgreSQL connectivity are verified on the target environment. A failed or unrun check keeps the corresponding database work blocked. Record specific remediation. Live Gemini remains optional for default checks. | 1 day |
| SH-03 | 1 | Scaffold pnpm workspaces | Hassan | P0 | SH-01 | Establish web and API packages, version pins, and shared check commands with frontend review. | Both developers can run workspace lint, type, and build commands from a clean checkout. | 1 day |
| SH-04 | 3 | Verify integrated MVP | Hassan | P0 | BE-05, FE-05 | Exercise browser-to-proxy-to-API workflows using the mock provider and test database with the frontend developer. | Auth and expired-session logout, CRUD, cross-user denial, dashboard updates, skill changes, analysis replacement, stale results, and failed re-analysis are verified. Results and any remaining blockers are recorded. | 1.5 days |

## Backend

| ID | Phase | Title | Owner | Priority | Dependencies | Description | Acceptance criteria | Effort |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| BE-01 | 1 | Establish PostgreSQL schema and migrations | Hassan | P0 | SH-01, SH-02, SH-03 | Implement Prisma schema and initial migrations. | Migrations apply to a disposable database. Ownership links, FK delete actions, unique skills, one analysis per application, revision fields, and lease constraints are tested. | 1.5 days |
| BE-02 | 2 | Implement auth and REST error handling | Hassan | P0 | BE-01 | Implement credential flows, session validation, and error mapping. | Register, login, session lookup, and logout match the contract. Credential and session errors are distinct. Verify Argon2id parameters and rate limiting, reject bad origins, and clear the cookie on idempotent logout. | 2 days |
| BE-03 | 2 | Implement applications and dashboard | Hassan | P0 | BE-02 | Add owner-scoped CRUD, filters, pagination, and counts. | Two-user tests cover cross-user denial. Lists and counts reflect changes and use stable pagination. | 2 days |
| BE-04 | 2 | Implement skills | Hassan | P1 | BE-02 | Add owner-scoped skill management and normalization. | Duplicate names within a profile conflict. Separate profiles can each use the same normalized name. | 1 day |
| BE-05 | 3 | Implement analysis and providers | Hassan | P1 | BE-03, BE-04 | Implement Gemini and mock adapters, result validation, replacement, and derived matches. | Mock-backed integration tests cover rate limiting, replacement, failure preservation, matching after skill updates, staleness, and multi-instance lease acquisition, expiry, recovery, and revision races. A live smoke test is optional when credentials and access are verified. | 3 days |

## Frontend

| ID | Phase | Title | Owner | Priority | Dependencies | Description | Acceptance criteria | Effort |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| FE-01 | 1 | Set up API client and mock fixtures | Frontend Developer | P0 | SH-01, SH-03 | Add typed transport, query setup, and deterministic fixture handlers. | Mock mode exercises success, validation, unauthorized, not found, and provider error responses using reviewed shapes. | 1.5 days |
| FE-02 | 2 | Build authentication, proxy, and navigation | Frontend Developer | P0 | FE-01 | Build auth forms, protected shell, and proxy behavior using simulated sessions. | Auth and session transitions work in fixtures. Proxy coverage verifies trusted origins, no-store, header and cookie forwarding, and idempotent logout. | 2 days |
| FE-03 | 2 | Build applications and dashboard screens | Frontend Developer | P0 | FE-02 | Add list filters, forms, details, and status totals. | Fixture tests cover CRUD, pagination, cache refresh, and responsive loading, empty, error, and success states. | 3 days |
| FE-04 | 2 | Build skill profile | Frontend Developer | P1 | FE-02 | Add create, rename, and delete flows with feedback. | Fixture tests cover mutations, duplicate skill feedback, and analysis query invalidation. | 1 day |
| FE-05 | 3 | Build analysis experience | Frontend Developer | P1 | FE-03, FE-04 | Show summary and matching, and trigger analysis and re-analysis through the API client. | Fixture tests cover empty, loading, success, overlapping and changed-description conflicts, and failed reruns with the previous result visible. Stale results prompt re-analysis. Keyboard and mobile checks pass. | 2 days |

FE-01 can start once SH-01 and SH-03 are complete. FE-01 through FE-05 can use deterministic HTTP fixtures without waiting for backend implementation. BE-01 requires verified Prisma generation and disposable PostgreSQL connectivity from SH-02. SH-03 can pin the candidate toolchain before those checks complete, and SH-02 must validate the versions actually used. SH-04 joins the two tracks once both are ready. If PostgreSQL or Prisma access is blocked, record the affected backend and integration checks in the project card while the frontend and backend unit-test work continues.
