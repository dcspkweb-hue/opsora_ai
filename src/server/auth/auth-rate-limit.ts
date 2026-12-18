
import "server-only";

import { checkRateLimit } from "@/server/auth/rate-limit";

type AuthRateLimitOptions = {
    ipLimit: number;
    identityLimit: number;
    windowMs: number;
};

const IP_SHAPE = /^[0-9a-fA-F:.]{3,45}$/;

/**
 * The caller's IP, for rate limiting. Headers set by the hosting platform come first
 * (Vercel and Railway overwrite these, so a client can't forge them). The left-most
 * X-Forwarded-For entry is chosen by the client, so we use the right-most one instead:
 * that's the address our own proxy saw.
 */
export function getClientIp(req: Request): string {
    const pick = (value: string | null | undefined) => {
        const ip = value?.trim();
        return ip && IP_SHAPE.test(ip) ? ip : null;
    };

    const forwarded = req.headers.get("x-forwarded-for")?.split(",") ?? [];

    return (
        pick(req.headers.get("x-vercel-forwarded-for")?.split(",")[0]) ||
        pick(req.headers.get("x-real-ip")) ||
        pick(forwarded[forwarded.length - 1]) ||
        "unknown"
    );
}

export async function enforceAuthRateLimit(
    req: Request,
    action: string,
    identity: string,
    options: AuthRateLimitOptions,
): Promise<Response | null> {
    const ip = getClientIp(req);

    const ipResult = await checkRateLimit(
        `auth:${action}:ip:${ip}`,
        options.ipLimit,
        options.windowMs,
    );

    let retryAfterSeconds = ipResult.retryAfterSeconds;
    let blocked = !ipResult.allowed;

    if (identity.trim()) {
        const identityResult = await checkRateLimit(
            `auth:${action}:identity:${identity.trim().toLowerCase()}`,
            options.identityLimit,
            options.windowMs,
        );

        if (!identityResult.allowed) {
            blocked = true;
            retryAfterSeconds = Math.max(
                retryAfterSeconds,
                identityResult.retryAfterSeconds,
            );
        }
    }

    if (!blocked) return null;

    return Response.json(
        { error: "Too many requests. Please try again later." },
        {
            status: 429,
            headers: {
                "Retry-After": String(Math.max(1, retryAfterSeconds)),
                "Cache-Control": "no-store",
            },
        },
    );
}
