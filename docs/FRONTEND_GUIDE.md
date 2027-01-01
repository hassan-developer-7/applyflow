# Frontend onboarding guide

ApplyFlow helps users track job applications and compare their skill profile with requirements extracted from saved job descriptions. The frontend developer owns the Next.js experience, responsive and accessible UI, component architecture, REST integration, and frontend testing. Hassan owns the backend contract and reviews integration and security changes. Application scaffolding and tool versions are pending.

## Start independently

1. Read the [MVP requirements](REQUIREMENTS.md) and review the owner-approved [REST contract](API_CONTRACT.md) with Hassan. Record the frontend developer’s review before dependent implementation. That review remains pending.
2. Follow the [frontend roadmap](ROADMAP.md#frontend) and create a feature branch for each task. Once scaffolding lands, use its pinned tools and documented commands.
3. Build against browser-facing HTTP fixtures while API implementations are in progress. Use the same typed API client in mock and integrated modes. Compare fixtures against the reviewed API contract during PR review.

## Pages and navigation

| Route | Access and deliverable |
| --- | --- |
| `/` | Resolve session, then send the user to dashboard or sign-in |
| `/login`, `/register` | Public credential forms with accessible validation and recoverable errors |
| `/dashboard` | Protected totals and status breakdown with a path to application creation |
| `/applications` | Protected paginated list, status filter, and create action |
| `/applications/new` | Protected application form |
| `/applications/[id]` | Protected details, edit and delete controls, analysis result and re-analysis |
| `/skills` | Protected skill list, add, rename, and remove controls |

Provide persistent Dashboard, Applications, and Skills navigation on protected pages, a sign-out control, and a clear way to return from details to the list. Review detailed layouts before UI implementation.

## Component organization

Under `apps/web/src`, put route entry points and layouts in `app/`, feature screens, forms, and query hooks in `features/`, shared UI primitives in `components/`, and transport and query setup in `lib/`. Co-locate feature fixtures and tests according to the agreed tooling. Use Server Components for the surrounding layout where useful and Client Components for interactive forms and TanStack Query interactions. Keep transport and credential handling outside presentation components.

## UI states

| State | Expected behavior |
| --- | --- |
| Loading | Show feedback near the affected content. Keep previous data visible during background refresh where useful. Prevent duplicate form submissions. |
| Empty | Offer the relevant action for a new dashboard, empty application list, or skill profile. Distinguish a filter with no results and an analysis that has never run. |
| Error | Show field errors alongside controls and place a summary where useful. Keep `INVALID_CREDENTIALS` on the sign-in form. Treat `UNAUTHENTICATED` as session loss. Hide foreign resource details on 404 and allow retry of recoverable reads. Preserve entered values on recoverable errors. |
| Success | Confirm completed changes, refresh affected data, and update navigation or focus when an item is created or deleted. Keep a previous analysis visible during re-analysis or after a provider failure. |

Target WCAG 2.2 AA. Use semantic headings, landmarks, labels, keyboard-accessible controls, visible focus, and appropriate announcements for async status. Restore focus when closing dialogs. Communicate statuses with text in addition to color. Verify narrow and wide layouts, zoom, and long English text. Keep list actions usable on mobile and provide confirmation before deletion.

## API and session integration

Use a same-origin API client for `/api/v1` through the Next.js proxy. Decode the documented error shape and expose normalized errors to forms and query hooks. Handle 204 without trying to parse JSON. Key application lists by filter and pagination. Invalidate application lists, affected details, and dashboard data after application writes. Invalidate analysis queries after skill mutations, because matches use the current skill profile. Refresh the affected analysis after a successful run. Disable duplicate analysis submissions while pending and avoid automatic retries. On 409 `ANALYSIS_IN_PROGRESS`, keep the current result visible and allow a later refresh. On `APPLICATION_CHANGED`, refresh application and analysis data. Display a re-analysis prompt when `isStale` is true. Invalidate the analysis query when its description is edited or cleared. Use a fresh cache per request when server rendering user-specific data.

Bootstrap authentication with `GET /auth/me` and avoid flashing protected UI while session resolution is pending. Login and registration rely on the proxy-forwarded HttpOnly cookie. Keep JWTs out of localStorage, sessionStorage, and client state. Sessions expire after 60 minutes and have no refresh token. Send logout through the same-origin proxy even after expiry when clearing the cookie. On successful logout or session expiry, clear user data from the query cache and direct the user to sign-in. If the UI accepts a return destination, constrain it to an internal route. APIs must enforce ownership independently of navigation guards.

## Mock and test strategy

Use an HTTP interceptor such as MSW, pending tooling approval, to simulate reviewed API responses and mutations. Start with deterministic users, UUIDs, and records. Reset fixture state between tests. Cover empty data, slow responses, field validation, session expiry, missing and foreign records, duplicate skills, provider failure, overlapping runs, description revision conflicts, stale results, and re-analysis. Simulate session state in fixtures and verify actual cookie behavior during integration with the NestJS API. Disable browser mocks in production builds.

Run component tests for forms, status feedback, keyboard interactions, and data rendering. Use an HTTP integration harness for query invalidation, pagination, session transitions, and error mapping. Run an end-to-end browser check with the proxy, real API, test PostgreSQL, and mock AI provider after integration. Check that the user can sign in, create an application, analyze it, edit a skill, see updated matches, and sign out. Verify a second account cannot see the first account's data.

## Frontend acceptance

The developer can demonstrate protected navigation, accessible forms, dashboard, application CRUD, skill editing, and analysis states using deterministic mocks. Contract tests show request and response alignment. Integrated smoke checks cover cookies and expired-session logout, ownership failures, query refresh, analysis conflicts and staleness, and preservation of the last successful analysis. The PR records the commands run and identifies any integrated checks pending an environment prerequisite.
