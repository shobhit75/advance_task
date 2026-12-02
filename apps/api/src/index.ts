import http from "http";
import { createApp } from "./app";
import { migrate } from "./migrate";
import { seed } from "./seed";
import { env } from "./env";
import { attachRealtime } from "./realtime";
import { ensureBucket } from "./storage";
import { enqueue } from "./queue";
import { startWorkers } from "./jobs";

async function main() {
  await migrate();
  if (env.seedOnStart) await seed();
  await ensureBucket().catch(() => undefined);

  // Render's free tier does not include background-worker instances. For the
  // demo deployment, run BullMQ workers in the API web process instead.
  if (env.enableWorkers) {
    const workers = startWorkers();
    workers.forEach((worker) => {
      worker.on("failed", (job, err) => {
        console.error("job_failed", worker.name, job?.id, err.message);
      });
      worker.on("completed", (job) => {
        console.log("job_completed", worker.name, job.id);
      });
    });
    console.log("embedded BullMQ workers started");
  }

  const app = createApp();
  const server = http.createServer(app);
  attachRealtime(server);

  // Wake the outbox queue periodically while this free web instance is active.
  setInterval(() => {
    enqueue("outbox", { tick: Date.now() }).catch(() => undefined);
  }, 10000);

  server.listen(env.port, () => {
    console.log(`api listening on ${env.port}`);
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
