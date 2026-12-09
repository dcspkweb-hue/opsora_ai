
import "server-only";

import { createHash } from "node:crypto";
import { db } from "@/server/db";

type RateLimitRow = {
    count: number;
    resetAt: Date;
};

type RateLimitResult = {
    allowed: boolean;
    limit: number;
    remaining: number;
    retryAfterSeconds: number;
    resetAt: Date;
};

/**
 * Atomically increments a PostgreSQL rate-limit bucket.
 *
 * The supplied identifier is hashed before storage so raw email
 * addresses and IP addresses are not stored in the rate-limit table.
 */
export async function checkRateLimit(
    identifier: string,
    limit: number,
    windowMs: number,
): Promise<RateLimitResult> {
    if (!identifier.trim()) {
        throw new Error("Rate-limit identifier cannot be empty");
    }

    if (!Number.isInteger(limit) || limit < 1) {
        throw new Error("Rate limit must be a positive integer");
    }

    if (!Number.isFinite(windowMs) || windowMs < 1) {
        throw new Error("Rate-limit window must be positive");
    }

    const now = new Date();
    const newResetAt = new Date(now.getTime() + windowMs);

    const key = createHash("sha256")
        .update(identifier)
        .digest("hex");

    const rows = await db.$queryRaw<RateLimitRow[]>`
    INSERT INTO "RateLimitBucket" AS bucket ("key", "count", "resetAt")
    VALUES (${key}, 1, ${newResetAt})
    ON CONFLICT ("key")
    DO UPDATE SET
      "count" = CASE
        WHEN bucket."resetAt" <= ${now} THEN 1
        ELSE bucket."count" + 1
      END,
      "resetAt" = CASE
        WHEN bucket."resetAt" <= ${now} THEN ${newResetAt}
        ELSE bucket."resetAt"
      END
    RETURNING "count", "resetAt"
  `;

    const row = rows[0];

    if (!row) {
        throw new Error("Could not update rate-limit bucket");
    }

    const allowed = row.count <= limit;

    return {
        allowed,
        limit,
        remaining: Math.max(0, limit - row.count),
        retryAfterSeconds: allowed
            ? 0
            : Math.max(
                1,
                Math.ceil((row.resetAt.getTime() - now.getTime()) / 1000),
            ),
        resetAt: row.resetAt,
    };
}
