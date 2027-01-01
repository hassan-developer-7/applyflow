# Database design

## Approved model

PostgreSQL and Prisma persist User, Application, Skill, and JobAnalysis. IDs are UUIDs. A user owns applications and skills. Analysis ownership follows its parent application. Option B permits zero or one JobAnalysis per application. Successful re-analysis replaces its payload, preserving its UUID. Skill matching is derived.

```mermaid
erDiagram
    USER ||--o{ APPLICATION : owns
    USER ||--o{ SKILL : owns
    APPLICATION ||--o| JOB_ANALYSIS : has
    USER {
        uuid id PK
        string email UK
        string passwordHash
        timestamptz createdAt
    }
    APPLICATION {
        uuid id PK
        uuid userId FK
        string company
        string jobTitle
        ApplicationStatus status
        date appliedOn
        text jobDescription
        bigint descriptionRevision
        uuid analysisLeaseToken
        timestamptz analysisLeaseExpiresAt
        timestamptz createdAt
        timestamptz updatedAt
    }
    SKILL {
        uuid id PK
        uuid userId FK
        string name
        string normalizedName
        timestamptz createdAt
    }
    JOB_ANALYSIS {
        uuid id PK
        uuid applicationId FK, UK
        text summary
        jsonb requiredSkills
        bigint analyzedDescriptionRevision
        timestamptz analyzedAt
    }
```

## Fields and constraints

| Entity | Fields and constraints |
| --- | --- |
| User | UUID primary key, unique canonical email, Argon2id password hash, and creation timestamp. |
| Application | UUID primary key, required User FK, company, job title, `ApplicationStatus`, nullable PostgreSQL date `appliedOn`, nullable job description, required `descriptionRevision`, nullable `analysisLeaseToken` and `analysisLeaseExpiresAt`, and creation and update timestamps. |
| Skill | UUID primary key, required User FK, display `name`, `normalizedName`, creation timestamp, and unique `(userId, normalizedName)`. |
| JobAnalysis | UUID primary key, required unique Application FK, summary, validated JSON array of required skill names, required `analyzedDescriptionRevision`, and latest successful `analyzedAt`. |

`ApplicationStatus` contains `SAVED`, `APPLIED`, `INTERVIEWING`, `OFFER`, `REJECTED`, and `WITHDRAWN`. Default to `SAVED`. All fields are required unless specified as nullable. The lease columns must both be null or both be present. Revisions are nonnegative integers. Exact UUID-generation defaults and UTC timestamp precision remain implementation decisions. Map timestamps consistently between Prisma and the API.

Initialize `descriptionRevision` to 0 at creation. On PATCH, normalize the description using the API trimming and null rules. Increment the revision atomically only when the stored value changes, including when cleared or set from null. Omitted or unchanged values keep the revision. The successful analysis write records the captured revision in `analyzedDescriptionRevision`. Derive `isStale` by comparing the two revisions. Lease bookkeeping must preserve business `updatedAt`.

For skill comparison, apply Unicode NFKC, trim and collapse Unicode whitespace runs to one ASCII space, then apply locale-independent Unicode lowercase. Measure the 1–80 normalized length in Unicode code points. Apply the same transform to profile names and provider skill names and retain the trimmed display names. Use deterministic ordering by normalized name.

## Indexes and lifecycle

- Application indexes `(userId, createdAt, id)` and `(userId, status)` support owner-scoped pagination, filtering, and counts. Verify plans with representative data.
- Unique indexes cover canonical email, per-owner normalized skill name, and analysis application ID.
- Cascade Application deletion to JobAnalysis. Restrict User deletion while applications or skills reference the User. Account deletion and retention policies are deployment decisions.
- Set owner IDs from the verified JWT subject and scope reads, writes, and aggregates. Resolve analysis through the owned application.
- Use the application-row lease and atomic finalization described in [Architecture](ARCHITECTURE.md#analysis-lifecycle-and-concurrency). Match the lease token and revision before upserting. The external AI call runs outside any transaction. Verify migration, FK actions, uniqueness, cross-user access, and concurrent runs on PostgreSQL.
