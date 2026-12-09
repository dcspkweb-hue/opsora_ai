
import "server-only";

import { z } from "zod";
import { db } from "@/server/db";
import { ApiError } from "@/server/http";

export const branchInput = z.object({
    name: z.string().trim().min(2).max(120),
    city: z.string().trim().max(100).nullable(),
    address: z.string().trim().max(250).nullable(),
    radiusM: z.number().int().min(50).max(5000),
    latitude: z.number().min(-90).max(90).nullable(),
    longitude: z.number().min(-180).max(180).nullable(),
});

export async function listBranches(companyId: string) {
    return db.location.findMany({
        where: { companyId },
        select: {
            id: true,
            name: true,
            city: true,
            address: true,
            latitude: true,
            longitude: true,
            radiusM: true,
            createdAt: true,
            _count: {
                select: {
                    employees: true,
                    shifts: true,
                },
            },
        },
        orderBy: { createdAt: "asc" },
    });
}

export async function createBranch(
    companyId: string,
    input: z.infer<typeof branchInput>,
) {
    return db.location.create({
        data: {
            companyId,
            name: input.name,
            city: input.city || null,
            address: input.address || null,
            radiusM: input.radiusM,
            latitude: input.latitude,
            longitude: input.longitude,
        },
        select: {
            id: true,
            name: true,
            city: true,
            address: true,
            latitude: true,
            longitude: true,
            radiusM: true,
            createdAt: true,
            _count: {
                select: {
                    employees: true,
                    shifts: true,
                },
            },
        },
    });
}


export const updateBranchInput = branchInput
    .partial()
    .refine(
        (input) => Object.keys(input).length > 0,
        "Provide at least one field to update",
    );

export async function updateBranch(
    companyId: string,
    branchId: string,
    input: z.infer<typeof updateBranchInput>,
) {
    const existing = await db.location.findFirst({
        where: {
            id: branchId,
            companyId,
        },
        select: { id: true },
    });

    if (!existing) {
        throw new ApiError(404, "Branch not found");
    }

    await db.location.update({
        where: { id: existing.id },
        data: input,
    });

    return db.location.findFirstOrThrow({
        where: {
            id: branchId,
            companyId,
        },
        select: {
            id: true,
            name: true,
            city: true,
            address: true,
            latitude: true,
            longitude: true,
            radiusM: true,
            createdAt: true,
            _count: {
                select: {
                    employees: true,
                    shifts: true,
                },
            },
        },
    });
}
