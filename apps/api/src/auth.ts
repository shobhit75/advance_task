import jwt from "jsonwebtoken";
import { randomUUID } from "crypto";
import { NextFunction, Response } from "express";
import { env } from "./env";
import { query, withTx } from "./db";
import { randomToken, sha256, verifyPassword } from "./crypto";
import { AuthedRequest, AuthUser } from "./types";
import { can, effectiveRole, Role } from "./rbac";
import { writeAudit } from "./audit";

export function signAccess(user: AuthUser) {
  return jwt.sign(
    {
      sub: user.id,
      org: user.organisationId,
      role: user.role,
      admin: user.is_platform_admin,
    },
    env.accessSecret,
    { expiresIn: env.accessTtl }
  );
}

export async function issueRefresh(userId: string, familyId?: string) {
  const raw = randomToken();
  const family = familyId || randomUUID();
  const expires = new Date(Date.now() + env.refreshTtl * 1000);
  await query(
    `INSERT INTO refresh_tokens (user_id, token_hash, family_id, expires_at) VALUES ($1,$2,$3,$4)`,
    [userId, sha256(raw), family, expires.toISOString()]
  );
  return { raw, family, expires };
}

/**
 * Lock the presented token before checking/replacing it. A concurrent refresh
 * waits on this row; it then observes replaced_by and revokes the token family.
 * The replacement insert and old-token update commit or roll back together.
 */
export async function rotateRefresh(presented: string, req: AuthedRequest) {
  const hash = sha256(presented);
  const result = await withTx(async (client) => {
    const found = await client.query(
      `SELECT * FROM refresh_tokens WHERE token_hash = $1 FOR UPDATE`,
      [hash]
    );
    const token = found.rows[0];
    if (!token) return { error: "invalid_refresh" as const };

    if (token.revoked_at || token.replaced_by) {
      await client.query(
        `UPDATE refresh_tokens SET revoked_at = now()
         WHERE family_id = $1 AND revoked_at IS NULL`,
        [token.family_id]
      );
      await writeAudit(client, {
        actorId: token.user_id,
        action: "auth.refresh_reuse",
        resourceType: "refresh_token",
        resourceId: token.id,
        ip: req.ip,
        userAgent: req.get("user-agent") || "",
      });
      return { error: "refresh_reuse_detected" as const };
    }

    if (new Date(token.expires_at) <= new Date()) {
      return { error: "refresh_expired" as const };
    }

    const raw = randomToken();
    const expires = new Date(Date.now() + env.refreshTtl * 1000);
    const inserted = await client.query(
      `INSERT INTO refresh_tokens (user_id, token_hash, family_id, expires_at)
       VALUES ($1,$2,$3,$4) RETURNING id`,
      [token.user_id, sha256(raw), token.family_id, expires.toISOString()]
    );
    await client.query(
      `UPDATE refresh_tokens
       SET revoked_at = now(), replaced_by = $1
       WHERE id = $2 AND revoked_at IS NULL AND replaced_by IS NULL`,
      [inserted.rows[0].id, token.id]
    );
    return {
      userId: token.user_id as string,
      refresh: { raw, family: token.family_id, expires },
    };
  });

  if ("error" in result) {
    throw Object.assign(new Error(result.error), { status: 401 });
  }
  return result;
}

export async function loadUser(userId: string, organisationId?: string | null): Promise<AuthUser | null> {
  const userRes = await query(`SELECT * FROM users WHERE id = $1`, [userId]);
  const user = userRes.rows[0];
  if (!user) return null;
  let orgId = organisationId || null;
  let orgRole: Role | null = null;
  if (orgId) {
    const m = await query(
      `SELECT role FROM memberships WHERE user_id = $1 AND organisation_id = $2`,
      [userId, orgId]
    );
    orgRole = (m.rows[0]?.role as Role) || null;
  } else {
    const m = await query(
      `SELECT organisation_id, role FROM memberships WHERE user_id = $1 ORDER BY created_at LIMIT 1`,
      [userId]
    );
    if (m.rows[0]) {
      orgId = m.rows[0].organisation_id;
      orgRole = m.rows[0].role;
    }
  }
  const role = effectiveRole({ is_platform_admin: user.is_platform_admin, orgRole });
  if (!role) return null;
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    is_platform_admin: user.is_platform_admin,
    organisationId: orgId,
    orgRole,
    role,
  };
}

export async function authenticatePassword(email: string, password: string) {
  const res = await query(`SELECT * FROM users WHERE email = $1`, [email.toLowerCase()]);
  const user = res.rows[0];
  if (!user) return null;
  const ok = await verifyPassword(password, user.password_hash);
  if (!ok) return null;
  return user;
}

export function setAuthCookies(res: Response, access: string, refresh: string) {
  const secure = env.nodeEnv === "production" || env.webOrigin.startsWith("https://");
  const sameSite = secure ? "none" : "lax";
  res.cookie("access_token", access, { httpOnly: true, sameSite, secure, maxAge: env.accessTtl * 1000, path: "/" });
  res.cookie("refresh_token", refresh, { httpOnly: true, sameSite, secure, maxAge: env.refreshTtl * 1000, path: "/" });
}

export function clearAuthCookies(res: Response) {
  res.clearCookie("access_token");
  res.clearCookie("refresh_token");
}

export async function authMiddleware(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  const bearer = header?.startsWith("Bearer ") ? header.slice(7) : null;
  const token = bearer || req.cookies?.access_token;
  if (!token) return res.status(401).json({ error: "unauthenticated" });
  try {
    const payload = jwt.verify(token, env.accessSecret) as { sub: string; org?: string };
    const orgHeader = (req.headers["x-organisation-id"] as string) || payload.org;
    const user = await loadUser(payload.sub, orgHeader);
    if (!user) return res.status(401).json({ error: "unauthenticated" });
    req.user = user;
    next();
  } catch {
    return res.status(401).json({ error: "unauthenticated" });
  }
}

export function requirePermission(action: Parameters<typeof can>[1]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.user || !can(req.user.role, action)) {
      return res.status(403).json({ error: "forbidden" });
    }
    if (!req.user.is_platform_admin && !req.user.organisationId && action !== "platform:admin") {
      return res.status(403).json({ error: "no_organisation" });
    }
    next();
  };
}

export function requireWrite(req: AuthedRequest, res: Response, next: NextFunction) {
  if (req.user?.role === "auditor") return res.status(403).json({ error: "auditor_readonly" });
  next();
}
