
import "dotenv/config";

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
    throw new Error("DATABASE_URL is not configured.");
}

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

const REVOKED_SESSION_RETENTION_DAYS = 30;

async function cleanupAuthData() {
    const now = new Date();

    const revokedSessionCutoff = new Date(
        now.getTime() -
        REVOKED_SESSION_RETENTION_DAYS * 24 * 60 * 60 * 1000,
    );

    const [sessions, rateLimitBuckets] = await prisma.$transaction([
        prisma.authSession.deleteMany({
            where: {
                OR: [
                    {
                        expiresAt: {
                            lt: now,
                        },
                    },
                    {
                        revokedAt: {
                            lt: revokedSessionCutoff,
                        },
                    },
                ],
            },
        }),

        prisma.rateLimitBucket.deleteMany({
            where: {
                resetAt: {
                    lt: now,
                },
            },
        }),
    ]);

    console.log("Authentication cleanup completed.");
    console.log(`Deleted expired/revoked sessions: ${sessions.count}`);
    console.log(`Deleted expired rate-limit buckets: ${rateLimitBuckets.count}`);
}

cleanupAuthData()
    .catch((error) => {
        console.error("Authentication cleanup failed:", error);
        process.exitCode = 1;
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
