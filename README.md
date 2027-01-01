# ApplyFlow

Track job applications from a saved role through an offer, keep a skill profile, and compare it with saved job descriptions. Each account sees only its own records. The dashboard counts Saved, Applied, Interviewing, Offer, Rejected, and Withdrawn applications.

## Docker quick start

Install Docker with Compose v2 and start in the repository root. Make a local configuration once. Preserve any existing `.env`.

```sh
cp .env.example .env
openssl rand -hex 48
```

Paste the generated value into `JWT_SECRET` in `.env`. Keep the file private. The default configuration uses the deterministic mock provider.

```sh
docker compose up --build -d --wait db api web
docker compose ps -a
```

Open [localhost:3000](http://localhost:3000) and create an account. Use this exact origin for the default cookie and origin settings. Compose starts PostgreSQL, runs the one-shot `migrate` service, starts NestJS on the private network, and then starts Next.js. The API and web runtime images run as the Node user. The development database is bound to loopback on port 5432. The optional test database runs separately on 5433.

```sh
docker compose logs migrate api web
docker compose down
```

The development database uses a named volume that survives shutdown. The test database is disposable. Docker builds require access to Docker Hub, the npm registry, Debian packages, and Prisma's official engine host. If migration reports a checksum download error, allow HTTPS to `binaries.prisma.sh` or provide a verified platform-specific schema engine for local Prisma CLI use. Keep checksum verification enabled.

## Local development

Use Node.js 24.22.3, pnpm 11.25.0 and Compose v2. Create `.env` as above. Stop any running Compose web and API services before using the same ports locally.

```sh
npm install --global pnpm@11.25.0
pnpm install --frozen-lockfile
docker compose up -d --wait db db-test
pnpm db:generate
pnpm db:migrate
pnpm db:seed
pnpm dev
```

In a second terminal run `pnpm dev:web`. Visit [localhost:3000](http://localhost:3000). The API listens at `http://127.0.0.1:3001/api/v1`. Installation generates Prisma Client automatically. Repeat generation after changing the schema. The optional seed creates demo@example.test once. Set SEED_PASSWORD before the first seed for a usable login, otherwise it gets a random password. You can always register a new account.

### Configuration

The API development script and Compose read the root `.env`. Next.js uses matching local defaults. For custom local proxy settings export API_ORIGIN and TRUSTED_ORIGINS in the web terminal or put just those settings in `apps/web/.env.local`.

| Variable | Purpose |
| --- | --- |
| DATABASE_URL | Development PostgreSQL connection. Compose uses its own internal database address. |
| TEST_DATABASE_URL | Dedicated disposable PostgreSQL database with permission to create schemas. |
| JWT_SECRET | Server-only random signing key of at least 32 characters. |
| TRUSTED_ORIGINS | Comma-separated exact browser origins without trailing slashes. Default is http://localhost:3000. |
| API_ORIGIN | Fixed server-side NestJS origin without a path. Compose uses http://api:3001. |
| PORT, HOST | API port and bind address. Defaults are 3001 and 127.0.0.1. |
| AI_PROVIDER | Use `mock` locally and in tests, or `gemini` to opt in to external analysis. |
| GEMINI_API_KEY, GEMINI_MODEL | Server-only Google credential and model name for live analysis. |
| CHROMIUM_PATH | Optional browser executable path for local tests. |

### Try the workflow

1. Add React to Skills. Save a job with the description “Build dashboards using React and TypeScript.”
2. Select Analyze to see React matched and TypeScript missing. Add TypeScript to your profile and reopen the role to see updated matches without another AI call.
3. Edit the description. The previous result remains visible with a stale warning until a successful re-analysis. Failed attempts preserve the last successful result.

Mock mode uses a fixed skill vocabulary. Gemini mode sends the saved job description to Google's API. Only enable it with appropriate credentials and permission to share the description. Keep provider keys and JWT secrets out of browser configuration.

## Testing and builds

```sh
docker compose up -d --wait db-test
pnpm --filter @applyflow/web exec playwright install --with-deps chromium
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

Run `pnpm --filter @applyflow/api test` or `pnpm --filter @applyflow/web test` to isolate a suite. Both use a disposable PostgreSQL database. The harness applies migration SQL directly to random schemas, then removes the schemas. The web tests use Node's test runner and Chromium with Playwright HTTP fixtures plus a real proxy-to-NestJS workflow. Leave ports 3200 and 3201 free and stop the local Next.js dev server before browser tests. Tests use no live provider credentials. GitHub Actions runs these checks with PostgreSQL 16 on pushes and pull requests.

## Architecture

- **apps/web** uses Next.js App Router, React, TypeScript, and TanStack Query. The browser only calls same-origin `/api/v1`. The route handler forwards allowed paths and methods to a fixed API origin, preserves session cookies and disables response caching.
- **apps/api** is a NestJS REST modular monolith. It validates requests, checks exact mutation origins, hashes passwords with Argon2id and signs 60-minute HttpOnly JWT cookies. Server-side ownership checks scope every resource to the authenticated user.
- **apps/api/prisma** contains the PostgreSQL schema, migrations and seed. Database leases prevent overlapping analysis writes. Revision checks reject outdated results. Each application retains one successful analysis and matches are computed from current skills.

## Deployment considerations

The Compose defaults are for local development. Use HTTPS, private database credentials, secret management and backups for a public deployment. The local Compose cookie exception is limited to http://localhost:3000. Authentication allows 20 attempts per peer IP per minute and analysis allows 10 calls per account per minute, per process. Configure trusted client identity behind the proxy and shared limits before scaling. Verify live Gemini access, hosting deadlines and quotas. Provider calls have a 30-second budget, analysis has a 40-second execution budget and database leases expire after 60 seconds.

[Requirements](docs/REQUIREMENTS.md) · [Architecture](docs/ARCHITECTURE.md) · [API contract](docs/API_CONTRACT.md) · [Database](docs/DATABASE.md) · [Frontend guide](docs/FRONTEND_GUIDE.md) · [Decisions](docs/DECISIONS.md) · [Contributing](CONTRIBUTING.md)
