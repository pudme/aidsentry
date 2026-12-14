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
 * Fixed-window counter backed by an atomic conditional increment
 * (DynamoDB `ADD count` with `count < limit`), with a TTL attribute for cleanup.
 * Returns false when the caller is over the limit.
 */
export async function tryConsumeRateLimit(
  db: Db,
  clock: Clock,
  identityKey: string,
  options: RateLimitOptions,
): Promise<boolean> {
  const nowMs = Date.parse(clock.isoNow());
  const windowStart = Math.floor(nowMs / 1000 / options.windowSeconds) * options.windowSeconds;
  return db.incrementBelowLimit({
    pk: `RATELIMIT#${options.keyPrefix}`,
    sk: `${identityKey}#${windowStart}`,
    limit: options.limit,
    ttl: windowStart + options.windowSeconds * 2,
    entityType: "RateLimit",
  });
}

/** Throws RATE_LIMITED (429) when the limit is exceeded. */
export async function consumeRateLimit(
  db: Db,
  clock: Clock,
  identityKey: string,
  options: RateLimitOptions,
): Promise<void> {
  const allowed = await tryConsumeRateLimit(db, clock, identityKey, options);
  if (!allowed) {
    throw new AppError("RATE_LIMITED", "Too many requests. Try again in a minute.", 429);
  }
}
