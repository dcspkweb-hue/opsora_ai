
import "server-only";

import { checkRateLimit } from "@/server/auth/rate-limit";

type AuthRateLimitOptions = {
    ipLimit: number;
    identityLimit: number;
    windowMs: number;
};

export function getClientIp(req: Request): string {
    // These headers must be set/sanitized by your trusted hosting proxy.
    const forwardedFor = req.headers.get("x-forwarded-for");

    if (forwardedFor) {
        return forwardedFor.split(",")[0].trim() || "unknown";
    }

    return (
        req.headers.get("x-real-ip")?.trim() ||
        req.headers.get("x-vercel-forwarded-for")?.split(",")[0].trim() ||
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
