# WorkSphere

WorkSphere is a multi-tenant project management and workflow automation platform for organisations, teams, projects, tasks, collaboration and reports. The application is split into a Next.js web console, versioned Express API, PostgreSQL, Redis-backed workers and a FastAPI analytics service.

## Start locally with Docker

1. Copy `.env.example` to `.env` and change secrets before using any non-local environment.
2. Start the stack:

   ```sh
   docker compose up --build
   ```

3. Open `http://localhost` for WorkSphere. The local stack also exposes the API on port 4000, analytics on 8001, MinIO console on 9001 and Mailpit on 8025.

Local demo accounts use `Password123!`: `admin@atlas.local`, `owner@acme.local`, `pm@acme.local`, `member@acme.local`, and `auditor@acme.local`. The Render demo blueprint seeds the same accounts with the private `DEMO_SEED_PASSWORD` you provide; turn `SEED_ON_START` off after the first successful seed.

## Services

- `apps/web`: role-specific Next.js app
- `apps/api`: Express REST API under `/v1`, migrations and OpenAPI at `/v1/docs`
- `apps/worker`: BullMQ workers for notifications, workflows and webhooks
- `apps/analytics`: FastAPI analytics endpoints and Python report worker
- `postgres`, `redis`, `minio`, `mailpit`, `nginx`: local dependencies and routing

## Tenant security

Organisation membership is the data boundary. API queries, relational constraints, analytics queries, object keys, queue messages and realtime events must preserve the active organisation. Cross-tenant access is a release blocker. See [architecture](docs/architecture.md) and [incident response and recovery](docs/incident-response.md).

## Production operations

The production Compose overlay expects real secrets and TLS certificates under `infra/certs`. Configure off-host encrypted PostgreSQL and object storage backups, monitoring, restricted network access, and a tested restore procedure before production use. The operational diagrams, incident triage, recovery steps and staging drills are documented in [incident response](docs/incident-response.md).

## Free demo deployment

A Render + Neon + Upstash demo blueprint is provided in [deploy-render-free.md](docs/deploy-render-free.md). It is intended for low-traffic demos only: free Render services sleep when idle, the embedded workers stop with their host services, and hosted object storage and email delivery are not configured.

## Exceptional submission guide

The implementation covers the required architecture dimensions: React/Next.js/TypeScript and a role-specific console; modular Node.js/Express REST APIs; normalized PostgreSQL migrations and composite tenant constraints; password authentication, refresh-token rotation and RBAC; FastAPI/Pydantic-compatible analytics and pandas processing; Redis/BullMQ workers with retryable side effects; email, S3-compatible storage, calendar, webhook and subscription-sandbox integrations; Docker Compose environments; GitHub Actions CI; layered tests; OpenAPI/Swagger; HTTPS production overlay, health/readiness and metrics; and architecture plus incident-response runbooks.

The primary reviewer journey is documented in [demo and evidence](docs/demo-and-evidence.md). Use [release checklist](docs/release-checklist.md) before submission. The implementation plan and outcome list are in [plan](plan.md) and [TODO](TODO.md). The web console publishes a route manifest at `/manus-routes.json` for preview and inspection tooling.

## Verification

```sh
npm ci
npm run typecheck
npm test
npm run build --workspace @atlas/web
python3 -m pytest -q apps/analytics
```

Run `docker compose config --quiet` and the production overlay config check on a machine with Docker. The database-backed security tests are opt-in with `RUN_DB_TESTS=true` and must target an isolated database because they create and mutate test data.

## Production gates

The local stack is intentionally convenient, not production-safe by default. Production requires rotated secrets, `SEED_ON_START=false`, real TLS certificates, private PostgreSQL/Redis/MinIO/Mailpit networking, off-host encrypted backups with a tested restore, queue and database monitoring, a staging migration rehearsal, and a rollback image. Readiness is dependency-aware; liveness is not.
