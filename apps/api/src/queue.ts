import { Queue, QueueEvents } from "bullmq";
import IORedis from "ioredis";
import { env } from "./env";

export const connection = new IORedis(env.redisUrl, { maxRetriesPerRequest: null });

const queues = new Map<string, Queue>();

export function getQueue(name: string) {
  let q = queues.get(name);
  if (!q) {
    q = new Queue(name, {
      connection,
      defaultJobOptions: {
        attempts: 5,
        backoff: { type: "exponential", delay: 2000 },
        removeOnComplete: 1000,
        removeOnFail: 5000,
      },
    });
    queues.set(name, q);
  }
  return q;
}

/**
 * Enqueue is deliberately strict: a caller must never treat a Redis/BullMQ
 * failure as a successfully published event. Outbox callers rely on rejection
 * to leave the database row pending for a later retry.
 */
export async function enqueue(name: string, data: unknown, opts?: { jobId?: string }) {
  return getQueue(name).add(name, data as object, {
    jobId: opts?.jobId,
  });
}

export function queueEvents(name: string) {
  return new QueueEvents(name, { connection });
}
