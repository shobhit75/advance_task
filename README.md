# WorkSphere

WorkSphere is a multi-tenant project management and workflow automation platform for organisations, teams, projects, tasks, collaboration and reports. The application is split into a Next.js web console, versioned Express API, PostgreSQL, Redis-backed workers and a FastAPI analytics service.

## Get started locally

The fastest way to try WorkSphere is Docker Compose. You need Git and Docker Desktop (Windows with the WSL 2 backend) or Docker Engine with Compose v2 on macOS/Linux.

The current setup is on the `fix/api-reliability-security` branch while its pull request is under review. Clone that branch:

```bash
git clone --branch fix/api-reliability-security --single-branch https://github.com/shobhit75/advance_task.git
cd advance_task
```

Create the local environment file and start all services:

**Windows PowerShell**
```powershell
Copy-Item .env.example .env
docker compose up --build -d
```

**macOS / Linux**
```bash
cp .env.example .env
docker compose up --build -d
```

Open **http://localhost** after the containers start. Check their status with `docker compose ps` and follow startup logs with `docker compose logs -f api worker analytics analytics-worker web nginx`.

The sample local demo accounts use `Password123!`: `admin@atlas.local`, `owner@acme.local`, `pm@acme.local`, `member@acme.local`, `auditor@acme.local`, and `owner@other.local`. This shared password is for local development only. Never expose a local instance publicly with sample credentials.

See the full [download and local run guide](docs/getting-started.md) for prerequisites, ZIP download instructions, ports, demo walkthrough, stopping/resetting the stack, verification commands, and troubleshooting.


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
