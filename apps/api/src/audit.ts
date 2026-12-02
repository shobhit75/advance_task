import { PoolClient } from "pg";
import { query, withTx } from "./db";

export async function writeAudit(
  client: PoolClient | null,
  row: {
    organisationId?: string | null;
    actorId?: string | null;
    action: string;
    resourceType: string;
    resourceId?: string | null;
    ip?: string;
    userAgent?: string;
    metadata?: unknown;
  }
) {
  const sql = `
    INSERT INTO audit_logs (organisation_id, actor_id, action, resource_type, resource_id, ip, user_agent, metadata)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
  `;
  const params = [
    row.organisationId || null,
    row.actorId || null,
    row.action,
    row.resourceType,
    row.resourceId || null,
    row.ip || null,
    row.userAgent || null,
    JSON.stringify(row.metadata || {}),
  ];
  if (client) await client.query(sql, params);
  else await query(sql, params);
}

/**
 * Persist the activity event and its realtime outbox message atomically.
 * A worker can publish the outbox row later even if the API process stops
 * immediately after this function returns.
 */
export async function writeActivity(
  organisationId: string,
  actorId: string | null,
  entityType: string,
  entityId: string | null,
  action: string,
  payload: unknown = {}
) {
  return withTx(async (client) => {
    const res = await client.query(
      `INSERT INTO activity_events (organisation_id, actor_id, entity_type, entity_id, action, payload)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [organisationId, actorId, entityType, entityId, action, JSON.stringify(payload)]
    );
    await client.query(
      `INSERT INTO outbox (topic, payload) VALUES ($1,$2)`,
      ["activity.created", JSON.stringify({ organisationId, payload: res.rows[0] })]
    );
    return res.rows[0];
  });
}

export async function enqueueOutbox(topic: string, payload: unknown) {
  await query(`INSERT INTO outbox (topic, payload) VALUES ($1,$2)`, [topic, JSON.stringify(payload)]);
}
