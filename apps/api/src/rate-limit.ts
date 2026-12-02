import { NextFunction, Request, Response } from "express";
import { createHash } from "crypto";
import { connection } from "./queue";

/**
 * Redis-backed fixed-window limiter. A Lua script increments and sets expiry
 * atomically so multiple API instances share the same limit.
 */
const incrementWindow = `
local count = redis.call("INCR", KEYS[1])
if count == 1 then
  redis.call("PEXPIRE", KEYS[1], ARGV[1])
end
local ttl = redis.call("PTTL", KEYS[1])
return { count, ttl }
`;

export function rateLimit(options: { name: string; limit: number; windowMs: number }) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || "unknown";
    const keyPart = createHash("sha256").update(ip).digest("hex").slice(0, 32);
    try {
      const result = (await connection.eval(
        incrementWindow,
        1,
        `rate-limit:${options.name}:${keyPart}`,
        String(options.windowMs)
      )) as [number, number];
      const count = Number(result[0]);
      const ttl = Math.max(1, Number(result[1]));
      res.setHeader("RateLimit-Limit", options.limit);
      res.setHeader("RateLimit-Remaining", Math.max(0, options.limit - count));
      if (count > options.limit) {
        res.setHeader("Retry-After", Math.ceil(ttl / 1000));
        return res.status(429).json({ error: "rate_limit_exceeded" });
      }
      return next();
    } catch (error) {
      // Fail closed for authentication-sensitive routes if Redis is unavailable.
      console.error("rate_limit_unavailable", options.name, error);
      return res.status(503).json({ error: "temporarily_unavailable" });
    }
  };
}
