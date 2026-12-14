import { AppError } from "./errors.js";
import type { Clock, Db } from "./ports/index.js";

export interface RateLimitOptions {
  /** Max requests allowed inside the window. */
  limit: number;
  /** Window length in seconds. */
  windowSeconds: number;
  keyPrefix: string;
}

/**
 * Per-key counter stored in DynamoDB/in-memory with a TTL attribute for cleanup.
 * Throws RATE_LIMITED (429) when the limit is exceeded.
 */
export async function consumeRateLimit(
  db: Db,
  clock: Clock,
  identityKey: string,
  options: RateLimitOptions,
): Promise<void> {
  const nowMs = Date.parse(clock.isoNow());
  const windowStart = Math.floor(nowMs / 1000 / options.windowSeconds) * options.windowSeconds;
  const pk = `RATELIMIT#${options.keyPrefix}`;
  const sk = `${identityKey}#${windowStart}`;
  const existing = await db.get(pk, sk);
  const count = existing ? Number(existing.count ?? 0) : 0;
  if (count >= options.limit) {
    throw new AppError("RATE_LIMITED", "Too many requests. Try again in a minute.", 429);
  }
  await db.put({
    item: {
      PK: pk,
      SK: sk,
      entityType: "RateLimit",
      count: count + 1,
      ttl: windowStart + options.windowSeconds * 2,
      updatedAt: clock.isoNow(),
    },
  });
}
