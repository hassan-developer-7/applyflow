# Contributing to ApplyFlow

## Coordinate work

Use GitHub Issues for task scope, owner, dependencies, and acceptance criteria. Use GitHub Projects to track progress with the statuses defined in the [roadmap](docs/ROADMAP.md). Review the owner-approved API contract, fixtures, and ownership rules together before dependent work begins. Record the frontend developer’s approval only after she reviews the contract. The frontend developer can use agreed fixtures while Hassan implements the corresponding endpoints.

## Branches and commits

Create a task branch from the current `main`, using `feat/<short-name>`, `fix/<short-name>`, `docs/<short-name>`, or `chore/<short-name>`. Keep unrelated changes on separate branches.

Use Conventional Commits in the form `type(scope): summary`, with the scope optional. Examples include `docs: define project foundation` and `feat(applications): add status filtering`.

## Pull requests

1. Open a PR targeting `main` and link the issue. Describe the change, contract or migration impact, test results, and remaining limitations. Include screenshots for relevant UI changes.
2. Move the issue to **In review** and request review from the other developer. Resolve review comments, rerun affected checks after changes, and request renewed review when needed.
3. Merge only after peer approval and applicable checks pass. Move the issue to **Done** after merge. GitHub enforcement of branch protection on this private repository is unconfirmed. Follow the team conventions regardless. Direct pushes to `main` are prohibited. Never commit credentials or environment secrets.

Hassan owns architecture, backend, the API contract, database, security, and provider integration. The Frontend Developer owns UI/UX, Next.js, accessibility, HTTP fixtures, and frontend tests and integration. Both developers own contract review, integration testing, PR review, and MVP acceptance.

## Review checklist

- Does the change meet the issue's acceptance criteria and respect approved architecture?
- Do API, frontend fixtures, documentation, and migrations agree where affected?
- Do validation, authentication, and ownership checks cover failure paths? Are secrets and private data protected?
- Do UI changes handle loading, empty, error, and success states with keyboard access and responsive layouts?
- Do tests cover the changed behavior and important regressions? Are blocked checks documented?

## Definition of Done

Acceptance criteria are demonstrated, applicable checks pass, and relevant docs, fixtures, and contracts reflect the change. Known limitations are visible in the PR and issue. The peer has approved the PR, the change is merged through the PR workflow, and the linked issue and project card reflect completion.
