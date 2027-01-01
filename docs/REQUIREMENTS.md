# Requirements

## MVP scope

ApplyFlow is an English-language, authenticated web application for maintaining job applications, monitoring progress, managing a skill profile, and analyzing job descriptions. The approved core entities are User, Application, Skill, and JobAnalysis. Every user can access only their own records.

The stories below define the owner-approved MVP. See the [API contract](API_CONTRACT.md) and [decision record](DECISIONS.md) for detailed behavior and open verification.

| ID | User story and functional requirement | Acceptance criteria |
| --- | --- | --- |
| FR-01 | As a user, I can register, sign in, see my session, and sign out. | Valid credentials establish a session through the web proxy. Invalid credentials do not. Protected features reject unauthenticated requests. Origin-checked sign-out clears the session cookie even if the session has expired or is missing or invalid. |
| FR-02 | As a user, I can create, list, view, edit, and delete my applications. | Valid changes persist and appear after reload. Invalid input returns field feedback. A different user cannot read, change, or delete an application by UUID. |
| FR-03 | As a user, I can see counts by application status. | Counts reflect my applications only, including after status updates. An account with no applications sees zero counts. |
| FR-04 | As a user, I can maintain my skills for comparison. | I can add, rename, and remove skills. The system rejects duplicate normalized names for my profile and permits separate users to have the same skill. |
| FR-05 | As a user, I can analyze a saved job description and see required skills and their matches against my profile. | Valid mock or Gemini output produces a retrievable result. Changes to my skills affect matches on the next read without another AI request. An application without a result has a distinguishable empty state. |
| FR-06 | As a user, I can re-analyze my application. | A successful rerun replaces the stored analysis. A failed rerun preserves the last successful analysis. Each application has at most one stored analysis and at most one active run. A description edit flags the prior result as stale and prompts re-analysis. |

## Non-functional requirements

- **Security and isolation.** Use UUIDs and enforce ownership server-side on every user-scoped request. Hash passwords with Argon2id. Use 60-minute HttpOnly JWT cookies, require exact trusted origins on unsafe requests, rate-limit authentication and analysis, and prevent exposure of secrets in client bundles, responses, and logs.
- **Reliability.** Keep failed provider calls from changing stored analyses. Validate provider output against the same schema for Gemini and mock. Make default development and automated tests independent of live Gemini.
- **Usability.** Provide responsive English screens, labeled controls, visible keyboard focus, and clear loading, empty, error, and success feedback. Target WCAG 2.2 AA.
- **Maintainability.** Keep code in the owning workspace and module, use versioned migrations, and agree on contract changes before consumer integration.
- **Operations.** Performance targets, availability targets, data retention, and deployment configuration are TBD. Agree on them before committing to production service levels.

## Out of scope for the MVP

Analysis history and version browsing are excluded by Option B. Shared workspaces, social login, email verification, password recovery, job-board imports, notifications, and billing are outside the approved MVP.

## Implementation and deployment verification

Verify date-only display without timezone shifts, accessibility, environment prerequisites, and provider deadlines. Revisit recovery and retention before public signup.
