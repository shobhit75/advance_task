# Deploy WorkSphere on Render + Neon + Upstash (free demo)

This blueprint is for a low-traffic demo, not production. It creates three Render Docker web services in Singapore: the Next.js web app, Express API, and FastAPI analytics API. Since Render's free plan does not provide free background workers, the API process runs the BullMQ workers and the analytics process runs the Python report consumer in a daemon thread. Those workers stop whenever their web service sleeps or restarts.

## 1. Create the managed data services

### Neon PostgreSQL

1. Create a free Neon project in **AWS Asia Pacific (Singapore) (ap-southeast-1)** to keep it near the Render services.
2. Use the project's **direct (non-pooled) connection string** for the API. The migration runner uses a PostgreSQL session advisory lock, so do not use Neon's pooled connection hostname for DATABASE_URL.
3. In Neon SQL Editor, before the first Render deployment, create the analytics login with a strong unique password:

   ~~~sql
   CREATE ROLE atlas_readonly LOGIN PASSWORD 'REPLACE_WITH_A_LONG_RANDOM_PASSWORD';
   ~~~

   Use a password you generate yourself; do not reuse the example local password. The migration grants this role access to the current database, and grants it SELECT plus INSERT/UPDATE on analytics_snapshots. The analytics service connects with this role.

4. Copy the direct connection string twice: once using the main Neon owner role (for API migrations) and once with the username/password changed to atlas_readonly and your chosen analytics password (for the analytics service). Keep the same host and database name, and include sslmode=require.

### Upstash Redis

1. Create a Redis database in **Singapore (ap-southeast-1)**.
2. Copy its **Redis TCP connection string with TLS**, which starts with rediss://. Do not use the REST URL or REST token: WorkSphere uses BullMQ/ioredis and blocking Redis list commands, which require the native Redis connection.
3. Keep the URL private. The free tier has limited storage, bandwidth and command quotas; watch usage in the Upstash console.

## 2. Create the Render Blueprint

1. Open https://dashboard.render.com/.
2. Choose **New + → Blueprint** and connect the GitHub repository shobhit75/advance_task.
3. Select the branch fix/api-reliability-security (the branch used by the draft pull request), not main.
4. Render should detect the root render.yaml. Keep the three services on the **Free** plan and Singapore region.
5. During setup, Render asks for the values marked sync: false:
   - worksphere-api / DATABASE_URL: Neon owner/direct connection string.
   - worksphere-api / REDIS_URL: Upstash rediss:// TCP connection string.
   - worksphere-api / DEMO_SEED_PASSWORD: a unique password at least 12 characters long. All demo users share this password.
   - worksphere-analytics / DATABASE_URL: Neon direct connection string using the atlas_readonly login you created above.
   - worksphere-analytics / REDIS_URL: the same Upstash rediss:// URL.
6. Allow Render to generate the JWT secrets from the worksphere-auth-secrets environment group. Do not paste JWT secrets into GitHub.

The default service addresses in the Blueprint are:

- Web: https://worksphere-web.onrender.com
- API: https://worksphere-api.onrender.com
- Analytics: https://worksphere-analytics.onrender.com

If Render assigns a different URL because a name is unavailable, update the web service's API_INTERNAL_URL, ANALYTICS_INTERNAL_URL, and NEXT_PUBLIC_WS_URL, and the API service's WEB_ORIGIN. Redeploy the affected services. These are public URLs because Render's free web services cannot use Render's private network.

## 3. Verify the deployment

After Render shows all three services as Live, open:

- Web: https://worksphere-web.onrender.com/
- API health: https://worksphere-api.onrender.com/healthz
- API readiness: https://worksphere-api.onrender.com/readyz
- Analytics health: https://worksphere-analytics.onrender.com/healthz

The API readiness endpoint should report PostgreSQL and Redis as healthy. Test login, create a task, open a second browser session to test realtime updates, and request an analytics report. Also inspect Render logs for migration completion and both embedded worker startup messages.

Seeded demo accounts are admin@atlas.local, owner@acme.local, pm@acme.local, member@acme.local, auditor@acme.local, and owner@other.local. They all use the private DEMO_SEED_PASSWORD you supplied. After the first successful seed, set SEED_ON_START=false on the API service and redeploy.

## 4. UptimeRobot (optional)

Create one HTTPS monitor for the web URL or the API /healthz endpoint to receive outage alerts. UptimeRobot's free checks are every five minutes. Do **not** treat it as a reliable keep-awake mechanism: polling keeps the monitored Render service active and can consume nearly the whole 750-hour monthly free instance allowance by itself. Monitoring each service would exceed that shared allowance. For a genuinely always-on demo, the free Render plan is not suitable.

## Free-tier and feature limits

- Render free web services sleep after 15 minutes without inbound traffic and can take about a minute to wake. The 750 free instance-hours are shared by services in the workspace. Local disk is ephemeral; this deployment does not store persistent files on Render.
- Neon and Upstash have their own free quotas and can throttle, suspend or require an upgrade when limits are reached. Monitor their usage dashboards.
- Object/file storage is not configured in this blueprint. The current API's MinIO/S3 adapter is not yet configured for a hosted S3 provider; do not rely on uploaded file bytes being retained. Use a proper S3-compatible store with SigV4 support in a later change.
- Email delivery is not configured. The local Mailpit SMTP settings are not usable in Render. Invitation emails will not be delivered until an authenticated email provider integration is added.
- The Python report worker is a daemon thread within the analytics web service. A hard process crash while a message is in its processing list can leave that message stranded; the existing worker code still needs a reaper/visibility timeout for crash recovery.
- The PR is still a draft and the deployment code has not yet been validated with a live Render/Neon/Upstash deployment or full test run. Use this for a demo only; do not put production customer data into it.

## Rollback

Render deploys from the GitHub branch selected at Blueprint creation. You can redeploy a previous successful Render deploy from its dashboard. Database migrations are applied by the API at startup; take a Neon backup/branch before testing schema changes and do not assume an application rollback reverses a database migration.
