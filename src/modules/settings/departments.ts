import "server-only";

import { z } from "zod";
import { db } from "@/server/db";
import { ApiError } from "@/server/http";

export const departmentInput = z.object({
  name: z.string().trim().min(2, "Department name must be at least 2 characters.").max(100),
});

export async function listDepartments(companyId: string) {
  return db.department.findMany({
    where: { companyId },
    select: {
      id: true,
      name: true,
      _count: {
        select: { employees: true },
      },
    },
    orderBy: { name: "asc" },
  });
}

export async function createDepartment(
  companyId: string,
  actorUserId: string,
  input: z.infer<typeof departmentInput>,
) {
  const existing = await db.department.findFirst({
    where: {
      companyId,
      name: { equals: input.name, mode: "insensitive" },
    },
    select: { id: true },
  });

  if (existing) {
    throw new ApiError(409, "A department with this name already exists.");
  }

  return db.$transaction(async (tx) => {
    const created = await tx.department.create({
      data: {
        companyId,
        name: input.name,
      },
      select: {
        id: true,
        name: true,
        _count: { select: { employees: true } },
      },
    });

    await tx.auditLog.create({
      data: {
        companyId,
        userId: actorUserId,
        action: "department.create",
        entity: "Department",
        entityId: created.id,
        after: { name: created.name },
      },
    });

    return created;
  });
}

export async function updateDepartment(
  companyId: string,
  actorUserId: string,
  departmentId: string,
  input: z.infer<typeof departmentInput>,
) {
  const existing = await db.department.findFirst({
    where: { id: departmentId, companyId },
    select: { id: true, name: true },
  });

  if (!existing) {
    throw new ApiError(404, "Department not found.");
  }

  const duplicate = await db.department.findFirst({
    where: {
      companyId,
      id: { not: departmentId },
      name: { equals: input.name, mode: "insensitive" },
    },
    select: { id: true },
  });

  if (duplicate) {
    throw new ApiError(409, "Another department with this name already exists.");
  }

  return db.$transaction(async (tx) => {
    const updated = await tx.department.update({
      where: { id: departmentId },
      data: { name: input.name },
      select: {
        id: true,
        name: true,
        _count: { select: { employees: true } },
      },
    });

    await tx.auditLog.create({
      data: {
        companyId,
        userId: actorUserId,
        action: "department.update",
        entity: "Department",
        entityId: updated.id,
        before: { name: existing.name },
        after: { name: updated.name },
      },
    });

    return updated;
  });
}

export async function deleteDepartment(
  companyId: string,
  actorUserId: string,
  departmentId: string,
) {
  const existing = await db.department.findFirst({
    where: { id: departmentId, companyId },
    select: {
      id: true,
      name: true,
      _count: { select: { employees: true } },
    },
  });

  if (!existing) {
    throw new ApiError(404, "Department not found.");
  }

  return db.$transaction(async (tx) => {
    // Safely unassign employees before deleting the department.
    const unassigned = await tx.employee.updateMany({
      where: { companyId, departmentId },
      data: { departmentId: null },
    });

    await tx.department.delete({
      where: { id: departmentId },
    });

    await tx.auditLog.create({
      data: {
        companyId,
        userId: actorUserId,
        action: "department.delete",
        entity: "Department",
        entityId: existing.id,
        before: {
          name: existing.name,
          employeeCount: existing._count.employees,
        },
        after: {
          unassignedEmployees: unassigned.count,
        },
      },
    });

    return {
      deleted: true,
      id: existing.id,
      unassignedEmployees: unassigned.count,
    };
  });
}
