
import "server-only";

import { z } from "zod";
import { db } from "@/server/db";
import { ApiError } from "@/server/http";
import type { Session } from "@/server/auth/session";

type PeopleRole = Session["role"];

const canManageAll = (role: PeopleRole) =>
    role === "OWNER" || role === "ADMIN";

async function getManagerLocationIds(userId: string, companyId: string) {
    const scopes = await db.managerScope.findMany({
        where: {
            userId,
            location: { companyId },
        },
        select: { locationId: true },
    });

    return scopes.map((scope) => scope.locationId);
}

async function getAuthorizedEmployee(
    session: Session,
    employeeId: string,
    allowInactive = false,
) {
    const { companyId, userId, role, employeeId: ownEmployeeId } = session;

    const employee = await db.employee.findFirst({
        where: {
            id: employeeId,
            companyId,
            ...(allowInactive ? {} : { status: "ACTIVE" }),
        },
        select: {
            id: true,
            userId: true,
            locationId: true,
            firstName: true,
            lastName: true,
            jobTitle: true,
        },
    });

    if (!employee) {
        throw new ApiError(404, "Employee not found");
    }

    if (role === "EMPLOYEE") {
        if (
            !ownEmployeeId ||
            employee.id !== ownEmployeeId ||
            employee.userId !== userId
        ) {
            throw new ApiError(404, "Employee not found");
        }
    } else if (role === "MANAGER") {
        const locationIds = await getManagerLocationIds(userId, companyId);

        if (
            !employee.locationId ||
            !locationIds.includes(employee.locationId)
        ) {
            throw new ApiError(404, "Employee not found");
        }
    } else if (!canManageAll(role)) {
        throw new ApiError(403, "You cannot access job descriptions");
    }

    return employee;
}

const jobDescriptionFields = {
    title: z.string().trim().min(1).max(160),
    summary: z.string().trim().max(5000).nullable().optional(),
    responsibilities: z.string().trim().max(12000).nullable().optional(),
    qualifications: z.string().trim().max(12000).nullable().optional(),
    requiredSkills: z.string().trim().max(12000).nullable().optional(),
    experienceRequirements: z.string().trim().max(5000).nullable().optional(),
    performanceExpectations: z.string().trim().max(12000).nullable().optional(),
};

export const createJobDescriptionInput = z.object(jobDescriptionFields);

export const updateJobDescriptionInput = z
    .object({
        title: jobDescriptionFields.title.optional(),
        summary: jobDescriptionFields.summary,
        responsibilities: jobDescriptionFields.responsibilities,
        qualifications: jobDescriptionFields.qualifications,
        requiredSkills: jobDescriptionFields.requiredSkills,
        experienceRequirements: jobDescriptionFields.experienceRequirements,
        performanceExpectations: jobDescriptionFields.performanceExpectations,
    })
    .refine((input) => Object.keys(input).length > 0, {
        message: "At least one field must be provided",
    });

export const jobDescriptionActionInput = z.object({
    action: z.enum(["PUBLISH", "ARCHIVE"]),
});

function auditSnapshot(jobDescription: {
    title: string;
    summary: string | null;
    responsibilities: string | null;
    qualifications: string | null;
    requiredSkills: string | null;
    experienceRequirements: string | null;
    performanceExpectations: string | null;
    status: string;
    publishedAt: Date | null;
}) {
    return {
        title: jobDescription.title,
        summary: jobDescription.summary,
        responsibilities: jobDescription.responsibilities,
        qualifications: jobDescription.qualifications,
        requiredSkills: jobDescription.requiredSkills,
        experienceRequirements: jobDescription.experienceRequirements,
        performanceExpectations: jobDescription.performanceExpectations,
        status: jobDescription.status,
        publishedAt: jobDescription.publishedAt?.toISOString() ?? null,
    };
}

export async function getJobDescription(
    session: Session,
    employeeId: string,
) {
    const employee = await getAuthorizedEmployee(
        session,
        employeeId,
        true,
    );

    const jobDescription = await db.jobDescription.findFirst({
        where: {
            companyId: session.companyId,
            employeeId: employee.id,
            ...(session.role === "EMPLOYEE" ? { status: "PUBLISHED" } : {}),
        },
    });

    return jobDescription;
}

export async function saveJobDescription(
    session: Session,
    employeeId: string,
    input: z.infer<typeof createJobDescriptionInput>,
) {
    const { companyId, userId, role } = session;

    if (role === "EMPLOYEE") {
        throw new ApiError(403, "Employees cannot manage job descriptions");
    }

    const employee = await getAuthorizedEmployee(session, employeeId);

    const existing = await db.jobDescription.findFirst({
        where: {
            companyId,
            employeeId: employee.id,
        },
    });

    if (existing?.status === "ARCHIVED") {
        throw new ApiError(
            409,
            "Archived job descriptions cannot be edited. Create a new version instead.",
        );
    }

    const before = existing ? auditSnapshot(existing) : undefined;

    return db.$transaction(async (tx) => {
        const jobDescription = existing
            ? await tx.jobDescription.update({
                where: { id: existing.id },
                data: {
                    ...input,
                    status: "DRAFT",
                    publishedAt: null,
                },
            })
            : await tx.jobDescription.create({
                data: {
                    companyId,
                    employeeId: employee.id,
                    ...input,
                },
            });

        await tx.auditLog.create({
            data: {
                companyId,
                userId,
                action: existing
                    ? "employee.job_description.update"
                    : "employee.job_description.create",
                entity: "JobDescription",
                entityId: jobDescription.id,
                ...(before ? { before } : {}),
                after: auditSnapshot(jobDescription),
            },
        });

        return jobDescription;
    });
}

export async function updateJobDescription(
    session: Session,
    employeeId: string,
    input: z.infer<typeof updateJobDescriptionInput>,
) {
    const { companyId, userId, role } = session;

    if (role === "EMPLOYEE") {
        throw new ApiError(403, "Employees cannot manage job descriptions");
    }

    const employee = await getAuthorizedEmployee(session, employeeId);

    const existing = await db.jobDescription.findFirst({
        where: {
            companyId,
            employeeId: employee.id,
        },
    });

    if (!existing) {
        throw new ApiError(404, "Job description not found");
    }

    if (existing.status === "ARCHIVED") {
        throw new ApiError(409, "Archived job descriptions cannot be edited");
    }

    const before = auditSnapshot(existing);

    return db.$transaction(async (tx) => {
        const updated = await tx.jobDescription.update({
            where: { id: existing.id },
            data: input,
        });

        await tx.auditLog.create({
            data: {
                companyId,
                userId,
                action: "employee.job_description.update",
                entity: "JobDescription",
                entityId: existing.id,
                before,
                after: auditSnapshot(updated),
            },
        });

        return updated;
    });
}

export async function changeJobDescriptionStatus(
    session: Session,
    employeeId: string,
    action: "PUBLISH" | "ARCHIVE",
) {
    const { companyId, userId, role } = session;

    if (role === "EMPLOYEE") {
        throw new ApiError(403, "Employees cannot manage job descriptions");
    }

    const employee = await getAuthorizedEmployee(session, employeeId);

    const existing = await db.jobDescription.findFirst({
        where: {
            companyId,
            employeeId: employee.id,
        },
    });

    if (!existing) {
        throw new ApiError(404, "Job description not found");
    }

    if (existing.status === "ARCHIVED") {
        throw new ApiError(409, "This job description is already archived");
    }

    if (action === "PUBLISH" && existing.status === "PUBLISHED") {
        throw new ApiError(409, "This job description is already published");
    }

    const before = auditSnapshot(existing);

    return db.$transaction(async (tx) => {
        const updated = await tx.jobDescription.update({
            where: { id: existing.id },
            data:
                action === "PUBLISH"
                    ? {
                        status: "PUBLISHED",
                        publishedAt: new Date(),
                    }
                    : {
                        status: "ARCHIVED",
                    },
        });

        await tx.auditLog.create({
            data: {
                companyId,
                userId,
                action:
                    action === "PUBLISH"
                        ? "employee.job_description.publish"
                        : "employee.job_description.archive",
                entity: "JobDescription",
                entityId: existing.id,
                before,
                after: auditSnapshot(updated),
            },
        });

        return updated;
    });
}
