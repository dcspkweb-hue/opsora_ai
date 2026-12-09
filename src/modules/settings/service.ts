
import "server-only";

import { z } from "zod";
import { db } from "@/server/db";

export const companyProfileInput = z.object({
    name: z.string().trim().min(2).max(120),
    industry: z.string().trim().max(80).nullable(),
    country: z.string().trim().min(2).max(80),
    timezone: z.string().trim().min(1).max(80),
    currency: z.string().trim().regex(/^[A-Z]{3}$/, "Use a valid 3-letter currency code"),
});

export async function getCompanyProfile(companyId: string) {
    return db.company.findUniqueOrThrow({
        where: { id: companyId },
        select: {
            id: true,
            name: true,
            industry: true,
            country: true,
            timezone: true,
            currency: true,
            plan: true,
            createdAt: true,
        },
    });
}

export async function updateCompanyProfile(
    companyId: string,
    input: z.infer<typeof companyProfileInput>,
) {
    return db.company.update({
        where: { id: companyId },
        data: {
            name: input.name,
            industry: input.industry || null,
            country: input.country,
            timezone: input.timezone,
            currency: input.currency,
        },
        select: {
            id: true,
            name: true,
            industry: true,
            country: true,
            timezone: true,
            currency: true,
            plan: true,
            createdAt: true,
        },
    });
}
