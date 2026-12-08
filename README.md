# ApplyFlow

ApplyFlow is an English-language portfolio application for tracking job applications and using AI to analyze job descriptions. Users will organize their applications, maintain a skill profile, see application statistics, and compare their skills with those identified in job descriptions.

This repository currently contains the project foundation documents. Application code and runnable development commands are planned for later tasks.

## Technology stack

| Area | Approved technology |
| --- | --- |
| Workspace | pnpm workspaces |
| Web | Next.js, React, TypeScript, TanStack Query |
| API | NestJS modular monolith, REST |
| Data | PostgreSQL, Prisma, UUID identifiers |
| Authentication | JWT in HttpOnly cookies through a Next.js proxy |
| Job analysis | Gemini API and a mock provider for development and tests |

## Planned repository layout

```text
apps/
  web/         Next.js application and API proxy
  api/         NestJS modules, Prisma schema, and migrations
docs/          Product, engineering, and collaboration documents
```

## Team

| Role | Responsibilities |
| --- | --- |
| Hassan | System analysis and architecture, backend, database and migrations, authentication and security, AI providers, API contract ownership, integration, and code review |
| Frontend Developer | UI/UX, Next.js frontend, responsive layouts and accessibility, API client and HTTP fixtures, frontend testing, and REST integration |
| Both developers | Contract review, integration testing, pull request reviews, and MVP acceptance |

The project owner approved D01–D17. Frontend contract review remains pending. With the reviewed contract and workspace in place, the frontend can develop against deterministic HTTP fixtures independently of the backend.

## Documentation

- [Approved decisions](docs/DECISIONS.md)
- [Requirements](docs/REQUIREMENTS.md)
- [Architecture](docs/ARCHITECTURE.md)
- [REST API contract](docs/API_CONTRACT.md)
- [Database design](docs/DATABASE.md)
- [Frontend onboarding](docs/FRONTEND_GUIDE.md)
- [Implementation roadmap](docs/ROADMAP.md)
- [Contributing](CONTRIBUTING.md)
- [Agent instructions](AGENTS.md)
