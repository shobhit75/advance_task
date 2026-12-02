# Download and run WorkSphere locally

This guide is for someone who has downloaded or cloned the repository and wants to run the full application on their own computer. The recommended path is Docker Compose: it starts the web app, API, database, queues, analytics service, object storage, email catcher, and reverse proxy together.

> **Branch note:** the reliability and setup updates are currently on `fix/api-reliability-security` and the pull request is still a draft. To get the version described here, clone that branch. After the pull request is merged, the normal default-branch clone command will be enough.

## 1. What you need

- Git, if you plan to clone the repository.
- Docker Desktop on Windows or Docker Engine on macOS/Linux, with Docker Compose v2 available as `docker compose`.
- Docker running before you start the project.
- A reliable internet connection for the first run, because Docker has to download base images and package dependencies.
- Around 8 GB of available RAM is recommended for running the complete stack comfortably. Docker Desktop must have access to enough memory.

On Windows, install Docker Desktop with the WSL 2 backend enabled. Open Docker Desktop and wait until it reports that the engine is running.

Confirm Docker is available:

~~~powershell
docker --version
docker compose version
~~~

On macOS/Linux, run the same commands in Terminal.

## 2. Download the repository

### Recommended: clone with Git

Open PowerShell (Windows) or Terminal (macOS/Linux):

~~~bash
git clone --branch fix/api-reliability-security --single-branch https://github.com/shobhit75/advance_task.git
cd advance_task
~~~

### Alternative: download a ZIP

1. Open the [WorkSphere repository](https://github.com/shobhit75/advance_task).
2. Select the `fix/api-reliability-security` branch from the branch selector.
3. Select **Code → Download ZIP**.
4. Extract the ZIP. GitHub normally names the extracted folder `advance_task-fix-api-reliability-security` (the exact name may vary); open a terminal in that extracted repository folder.

Do not download the default `main` branch while this pull request is still unmerged if you want the setup described in this guide.

## 3. Create your local environment file

Docker Compose reads local configuration from a file named `.env`. The repository supplies a safe-for-local-development template called `.env.example`.

On Windows PowerShell:

~~~powershell
Copy-Item .env.example .env
notepad .env
~~~

On macOS/Linux:

~~~bash
cp .env.example .env
~~~

For a first local run, the sample values can be left as they are. They are development-only credentials, not production secrets. The sample configuration includes:

- PostgreSQL database name and local credentials.
- Redis connection on the Compose network.
- Local JWT signing secrets.
- S3-compatible local storage credentials.
- Mailpit as a local SMTP catcher.
- Demo database seeding enabled.

**Never use the sample passwords or secrets on a public deployment.** The `.env` file is ignored by Git and excluded from Docker build contexts. Do not commit it or send it to anyone.

## 4. Build and start the application

Make sure Docker is running, then from the repository root run:

~~~bash
docker compose up --build -d
~~~

The first run can take longer because Docker downloads images and builds the API, worker, analytics, and web containers. The command returns to the terminal after starting the containers.

Check their state:

~~~bash
docker compose ps
~~~

Wait for PostgreSQL and Redis to become healthy and for the API to finish its database migrations and initial demo seeding. To follow the startup logs:

~~~bash
docker compose logs -f api worker analytics analytics-worker web nginx
~~~

Press **Ctrl+C** to stop following the logs; this does not stop the containers.

## 5. Open WorkSphere

Open the web application:

- **WorkSphere:** http://localhost
- **API health:** http://localhost:4000/healthz
- **API readiness:** http://localhost:4000/readyz
- **API documentation:** http://localhost:4000/v1/docs
- **Analytics health:** http://localhost:8001/healthz
- **Object storage console:** http://localhost:9001
- **Mailpit inbox:** http://localhost:8025

The normal entry point is `http://localhost` through Nginx. The full local port map is:

| Service | Local address / port | Purpose |
|---|---|---|
| Nginx | `http://localhost` (80) | Main browser entry point and reverse proxy |
| Next.js web | `http://localhost:3000` | Direct frontend development access |
| Express API | `http://localhost:4000` | REST API, health checks and OpenAPI docs |
| PostgreSQL | `localhost:5432` | Local application database |
| Redis | `localhost:6379` | BullMQ, rate limits, realtime pub/sub and report queue |
| FastAPI analytics | `http://localhost:8001` | Analytics HTTP API |
| S3-compatible storage API | `http://localhost:9000` | Local object-storage endpoint |
| Storage console | `http://localhost:9001` | Local S3-compatible storage administration |
| Mailpit SMTP | `localhost:1025` | Local outgoing mail catcher |
| Mailpit inbox | `http://localhost:8025` | View emails captured during local testing |

These ports are published on your local computer for development. Do not expose PostgreSQL, Redis, or the storage console to a public network.

## 6. Sign in with the local demo accounts

The local seed creates these users when the database is empty:

| Role / purpose | Email |
|---|---|
| Platform administrator | `admin@atlas.local` |
| Organisation owner | `owner@acme.local` |
| Project manager | `pm@acme.local` |
| Team member | `member@acme.local` |
| Auditor (read-only) | `auditor@acme.local` |
| Second-organisation owner | `owner@other.local` |

**Local demo password for all these accounts:** `Password123!`

These accounts exist only to help explore the demo. Do not expose a publicly reachable instance while using this shared password. For a public demo, set a unique `DEMO_SEED_PASSWORD` before enabling seeding, and turn `SEED_ON_START=false` after the first successful seed.

## 7. Try a basic workflow

Sign in as `owner@acme.local` and explore the organisation dashboard. Create a project, add tasks, assign tasks to team members, and add comments. Sign in in a second browser session as `member@acme.local` to explore the member view and live updates. Sign in as `auditor@acme.local` to see the read-only audit experience.

Analytics endpoints require a valid access token and an organisation the user is allowed to access. The reports page uses the Python analytics worker and Redis report queue.

## 8. Stop, restart, or reset the local stack

Stop the containers but preserve the database, Redis data, and object-storage volume:

~~~bash
docker compose down
~~~

Start them again later:

~~~bash
docker compose up -d
~~~

Follow logs:

~~~bash
docker compose logs -f api
~~~

**Full reset (destructive):** this deletes the Compose volumes, including the local PostgreSQL database, Redis data, and object-storage files. Use it only when you are happy to lose local data:

~~~bash
docker compose down -v
~~~

Then run `docker compose up --build -d` again to create a fresh demo database.

## 9. Run checks without starting the full stack

From the repository root, the same checks used by GitHub Actions can be run locally:

~~~bash
npm ci
npm run typecheck
npm test
npm run build --workspace @atlas/web
python3 -m pip install -r apps/analytics/requirements.txt
python3 -m pytest -q apps/analytics
~~~

Validate the Compose files:

~~~bash
docker compose config --quiet
docker compose -f docker-compose.yml -f docker-compose.prod.yml config --quiet
~~~

The database-backed security tests are opt-in and should only run against a separate throwaway test database; they create and modify test data.

## Troubleshooting

### Docker says the engine is unavailable

Open Docker Desktop and wait for the engine to finish starting. Then rerun `docker compose up --build -d`.

### Docker says it cannot find `.env`

Create it from the example in step 3. Run the command from the repository root, where `docker-compose.yml` and `.env.example` are located.

### The browser shows a 502 or cannot connect

The frontend proxy can only reach the API when the API container is running. Check:

~~~bash
docker compose ps
docker compose logs --tail=150 api postgres redis web nginx
~~~

Resolve the first failing container before retrying the browser. The API's `/readyz` endpoint should return a healthy response only after PostgreSQL and Redis are reachable.

### A port is already in use

The default local stack uses ports 80, 3000, 4000, 5432, 6379, 8001, 9000, 9001, 1025, and 8025. Stop the application already using the conflicting port, or change the host-side port in `docker-compose.yml`. For example, changing Nginx's mapping from `80:80` to `8080:80` makes the main app available at `http://localhost:8080`.

### The object-storage image fails to download

The local Compose stack uses the published [PGSTY SILO S3-compatible image](https://github.com/pgsty/silo/releases), which replaced the unavailable `minio/minio` Docker Hub image used by older configurations. Try:

~~~bash
docker compose pull minio
docker compose up -d
~~~

The repository pins the `RELEASE.2026-11-12T00-00-00Z` image tag. If Docker Hub is temporarily unavailable, retry the pull and inspect the Docker error before changing the image.

### Login does not work after an earlier run

The demo seed runs only when the database does not already contain the seed administrator. If you changed the password or have old data in the named volume, the original sample password may no longer work. You can reset the local demo database with `docker compose down -v`, but this permanently deletes all local data.

## 10. Optional: deploy a hosted free demo

If you want a hosted demo rather than running Docker locally, follow [Deploy WorkSphere on Render + Neon + Upstash](deploy-render-free.md). That path requires separate provider accounts and is subject to free-tier sleep, shared usage quotas, and feature limitations. It is not a replacement for a production deployment.
