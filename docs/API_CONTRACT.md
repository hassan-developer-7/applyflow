# REST API contract

## Approved MVP contract

The browser base path is `/api/v1`. The table paths below are relative to that prefix. Path IDs are UUIDs. See [Decisions](DECISIONS.md) for the approved baseline and remaining verification.

## Protocol, authentication, and errors

Requests and responses with bodies use JSON. Registration and login issue a JWT with a fixed 60-minute lifetime in the host-only `applyflow_session` cookie with `HttpOnly; SameSite=Lax; Path=/`, a matching 60-minute max age, and Secure over HTTPS. No refresh tokens are issued. Keep JWTs out of localStorage and sessionStorage. Protected routes validate signature, expiration, and subject.

Registration, login, and logout require no valid session. Logout is idempotent and always clears the cookie with matching scope after the origin check, including when a session is missing, invalid, or expired. Clearing the cookie does not revoke a previously copied JWT before its expiration. All other routes require a valid session.

Require exact trusted-origin validation on unsafe browser methods. Reject missing or untrusted origins, including on logout. Use a fixed backend origin, trusted forwarding, and `Cache-Control: no-store` on authentication and user-data responses as detailed in [Architecture](ARCHITECTURE.md#authentication-flow). Derive ownership from the verified JWT subject. Return the same 404 for missing and foreign resources. Reject unknown request fields and client-supplied ownership fields.

Errors use a stable machine-readable code and an English message. `fields` appears when field-level feedback applies.

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Check the highlighted fields.",
    "fields": {"jobTitle": ["Enter a job title."]}
  }
}
```

| HTTP status | Codes and meaning |
| --- | --- |
| 400 | `VALIDATION_ERROR` for invalid fields, parameters, or JSON |
| 401 | `UNAUTHENTICATED` for an invalid or expired session, or `INVALID_CREDENTIALS` for failed login |
| 403 | `ORIGIN_NOT_ALLOWED` for a rejected mutation origin |
| 404 | `NOT_FOUND` for missing or foreign records, or `ANALYSIS_NOT_FOUND` for an owned application with no analysis |
| 409 | `EMAIL_IN_USE`, `SKILL_ALREADY_EXISTS`, `APPLICATION_CHANGED`, or `ANALYSIS_IN_PROGRESS` |
| 429 | `RATE_LIMITED` with `Retry-After` when available. Rate-limit authentication and analysis. Thresholds, windows, and enforcement details require implementation verification. |
| 500 | `INTERNAL_ERROR` with a generic client message |
| 502 | `ANALYSIS_PROVIDER_ERROR` for provider failure or invalid output |
| 504 | `ANALYSIS_TIMEOUT` for a provider timeout |

## Authentication

| Method and path | Request | Success |
| --- | --- | --- |
| POST `/auth/register` | `{"email":"alex@example.com","password":"example-passphrase"}` | 201, user and session cookie |
| POST `/auth/login` | Same shape as register | 200, user and session cookie |
| GET `/auth/me` | No body | 200, user |
| POST `/auth/logout` | No body | 204, clear session cookie |

The shared user response is `{"id":"d5e6db22-5be5-4e42-9c2a-73692b83205b","email":"alex@example.com"}`. Validate email syntax, trim and canonicalize email to lowercase, and limit it to 254 characters. Registration passwords are 12–128 characters, validated without trimming. Login accepts a nonempty password within the upper bound. Hash passwords with Argon2id before persistence. Select parameters through environment verification and benchmarking. Duplicate registration returns 409 `EMAIL_IN_USE`, which discloses account existence.

## Applications

| Method and path | Request | Success |
| --- | --- | --- |
| GET `/applications` | Optional `status`, `page` (default 1), and `pageSize` (default 20, max 100) | 200, `{items: Application[], page: integer, pageSize: integer, total: integer}` |
| POST `/applications` | Create body below | 201, application |
| GET `/applications/{applicationId}` | No body | 200, application |
| PATCH `/applications/{applicationId}` | Nonempty subset of create fields, for example `{"status":"INTERVIEWING"}` | 200, updated application |
| DELETE `/applications/{applicationId}` | No body | 204, including removal of its analysis |

Create body example

```json
{
  "company": "Example Studio",
  "jobTitle": "Frontend Developer",
  "status": "APPLIED",
  "appliedOn": "2026-12-04",
  "jobDescription": "Build accessible React components."
}
```

`Application` response and nonempty list item example

```json
{
  "id": "17d50d7f-9fbe-41c4-8e95-7c5e0bb168e6",
  "company": "Example Studio",
  "jobTitle": "Frontend Developer",
  "status": "APPLIED",
  "appliedOn": "2026-12-04",
  "jobDescription": "Build accessible React components.",
  "createdAt": "2026-12-04T10:00:00Z",
  "updatedAt": "2026-12-04T10:00:00Z"
}
```

Trim company and title and require 1–120 characters each. Status defaults to `SAVED` and accepts `SAVED`, `APPLIED`, `INTERVIEWING`, `OFFER`, `REJECTED`, or `WITHDRAWN`. All transitions are allowed. `appliedOn` is a valid YYYY-MM-DD calendar date or null. `jobDescription` is null or 1–20,000 characters after trimming. Both optional fields default to null. PATCH omission preserves a field and null clears a nullable field. Require positive integer `page` and `pageSize`. List counts apply the same owner and status filters as items. Sort by creation time descending, then ID descending.

## Dashboard statistics

`GET /dashboard/stats` takes no body or query parameters and returns 200 with counts for the authenticated user across all applications. Include every status even when its count is zero.

```json
{
  "total": 2,
  "byStatus": {"SAVED": 1, "APPLIED": 1, "INTERVIEWING": 0, "OFFER": 0, "REJECTED": 0, "WITHDRAWN": 0}
}
```

## Skills

| Method and path | Request | Success |
| --- | --- | --- |
| GET `/skills` | No body | 200, `{items: Skill[]}` |
| POST `/skills` | `{"name":"React"}` | 201, skill |
| PATCH `/skills/{skillId}` | `{"name":"TypeScript"}` | 200, updated skill |
| DELETE `/skills/{skillId}` | No body | 204 |

`Skill` response and nonempty list item example `{"id":"6fc484a6-9466-437c-bfa7-7de35ac6feb3","name":"React"}`. Trim names and require 1–80 characters after normalization. Deduplicate using the normalization rules in [Database](DATABASE.md). Return skills ordered by normalized name.

## AI analysis

| Method and path | Request | Success |
| --- | --- | --- |
| GET `/applications/{applicationId}/analysis` | No body | 200, analysis with current matches |
| POST `/applications/{applicationId}/analysis` | No body. Analyze the stored job description. | 200, newly created or replaced analysis with current matches |

```json
{
  "id": "56e4069e-38a4-4d2b-a8c0-31cbf79feecf",
  "applicationId": "17d50d7f-9fbe-41c4-8e95-7c5e0bb168e6",
  "summary": "Build and test accessible React components.",
  "requiredSkills": ["React", "Accessibility"],
  "matchedSkills": ["React"],
  "missingSkills": ["Accessibility"],
  "analyzedAt": "2026-12-04T10:05:00Z",
  "isStale": false
}
```

POST runs synchronously with a provisional 30-second provider timeout. Return 400 `VALIDATION_ERROR` with a `jobDescription` field error if the description is missing. Require a nonblank provider summary up to 2,000 characters and at most 50 required skills, each 1–80 characters after normalization. Deduplicate skills by normalized name and preserve first occurrence order. Recompute matched and missing arrays using the current skill profile on both GET and POST.

Return 404 `ANALYSIS_NOT_FOUND` if an owned application has no stored analysis. Return 409 `ANALYSIS_IN_PROGRESS` when another run owns the lease or finalization loses the lease. Return 409 `APPLICATION_CHANGED` if the stored description revision changed during a run, and 404 `NOT_FOUND` if the application was deleted. Provider failure or invalid output returns 502, and provider timeout returns 504. Failed runs preserve the previous successful analysis if the application still exists.

A successful rerun atomically replaces the payload and keeps the existing analysis UUID. `isStale` is a boolean comparing the stored analysis revision with the current description revision at response time. Editing or clearing a description retains the analysis and makes it stale. Skill changes update derived matches without changing staleness. No history is exposed. See [analysis lifecycle and concurrency](ARCHITECTURE.md#analysis-lifecycle-and-concurrency).
