import "server-only";

import { z } from "zod";
import { db } from "@/server/db";
import { ApiError } from "@/server/http";
import type { Session } from "@/server/auth/session";
import { scopeLocationIds } from "@/server/auth/scope";

export const branchInput = z.object({
    name: z.string().trim().min(2).max(120),
    city: z.string().trim().max(100).nullable(),
    address: z.string().trim().max(250).nullable(),
    radiusM: z.number().int().min(50).max(5000),
    latitude: z.number().min(-90).max(90).nullable(),
    longitude: z.number().min(-180).max(180).nullable(),
    geofence: z.boolean().optional(),
});

/** What a manager may change on a branch they manage: only where the office is. */
export const officeInput = z
    .object({
        radiusM: z.number().int().min(50).max(5000),
        latitude: z.number().min(-90).max(90).nullable(),
        longitude: z.number().min(-180).max(180).nullable(),
        geofence: z.boolean(),
    })
    .refine((o) => (o.latitude === null) === (o.longitude === null), "Enter both latitude and longitude, or neither.")
    .refine((o) => !o.geofence || o.latitude !== null, "Set the office location before requiring clock-in at the office.");

const branchSelect = {
    id: true,
    name: true,
    city: true,
    address: true,
    latitude: true,
    longitude: true,
    radiusM: true,
    geofence: true,
    createdAt: true,
    _count: {
        select: {
            employees: true,
            shifts: true,
        },
    },
} as const;

/** Rejects a geofence without coordinates, which would lock everyone out. */
function assertGeofenceHasCenter(
    geofence: boolean | undefined,
    latitude: number | null | undefined,
) {
    if (geofence && (latitude === null || latitude === undefined)) {
        throw new ApiError(400, "Set the office location before requiring clock-in at the office.");
    }
}

export async function listBranches(session: Session) {
    const [branches, scope] = await Promise.all([
        db.location.findMany({
            where: { companyId: session.companyId },
            select: branchSelect,
            orderBy: { createdAt: "asc" },
        }),
        session.role === "EMPLOYEE" ? Promise.resolve([] as string[]) : scopeLocationIds(session),
    ]);

    // canSetOffice: owners/admins for every branch, managers for the ones they manage.
    return branches.map((branch) => ({
        ...branch,
        canSetOffice: scope === null || scope.includes(branch.id),
    }));
}

export async function createBranch(
    companyId: string,
    input: z.infer<typeof branchInput>,
) {
    assertGeofenceHasCenter(input.geofence, input.latitude);

    const branch = await db.location.create({
        data: {
            companyId,
            name: input.name,
            city: input.city || null,
            address: input.address || null,
            radiusM: input.radiusM,
            latitude: input.latitude,
            longitude: input.longitude,
            geofence: input.geofence ?? false,
        },
        select: branchSelect,
    });
    return { ...branch, canSetOffice: true };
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
        select: { id: true, latitude: true, geofence: true },
    });

    if (!existing) {
        throw new ApiError(404, "Branch not found");
    }

    assertGeofenceHasCenter(
        input.geofence ?? existing.geofence,
        input.latitude === undefined ? existing.latitude : input.latitude,
    );

    await db.location.update({
        where: { id: existing.id },
        data: input,
    });

    const branch = await db.location.findFirstOrThrow({
        where: {
            id: branchId,
            companyId,
        },
        select: branchSelect,
    });
    return { ...branch, canSetOffice: true };
}

/** Sets where a branch's office is, by an owner, admin or a manager of that branch. */
export async function setBranchOffice(
    session: Session,
    branchId: string,
    input: z.infer<typeof officeInput>,
) {
    const scope = await scopeLocationIds(session);
    if (scope !== null && !scope.includes(branchId)) {
        throw new ApiError(403, "You can only set the office location of branches you manage.");
    }

    const existing = await db.location.findFirst({
        where: { id: branchId, companyId: session.companyId },
        select: { id: true, latitude: true, longitude: true, radiusM: true, geofence: true },
    });
    if (!existing) {
        throw new ApiError(404, "Branch not found");
    }

    const branch = await db.location.update({
        where: { id: existing.id },
        data: input,
        select: branchSelect,
    });

    await db.auditLog
        .create({
            data: {
                companyId: session.companyId,
                userId: session.userId,
                action: "branch.office.update",
                entity: "Location",
                entityId: branch.id,
                before: {
                    latitude: existing.latitude,
                    longitude: existing.longitude,
                    radiusM: existing.radiusM,
                    geofence: existing.geofence,
                },
                after: input,
            },
        })
        .catch(() => undefined);

    return { ...branch, canSetOffice: true };
}
