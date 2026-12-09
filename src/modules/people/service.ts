
import "server-only";
import { z } from "zod";
import { db } from "@/server/db";
import { ApiError } from "@/server/http";

/** All employee queries are scoped to the active organization. */

export const employeeInput = z.object({
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  email: z.string().email().optional(),
  phone: z.string().optional(),
  jobTitle: z.string().optional(),
  locationId: z.string().min(1).nullable().optional(),
  departmentId: z.string().min(1).nullable().optional(),
  monthlySalary: z.number().int().nonnegative().nullable().optional(),
});

export async function listEmployees(
  companyId: string,
  q?: string,
  canSeePay = false,
) {
  const employees = await db.employee.findMany({
    where: {
      companyId,
      ...(q
        ? {
          OR: [
            { firstName: { contains: q, mode: "insensitive" } },
            { lastName: { contains: q, mode: "insensitive" } },
            { jobTitle: { contains: q, mode: "insensitive" } },
          ],
        }
        : {}),
    },
    include: {
      location: {
        select: { id: true, name: true },
      },
      department: {
        select: { id: true, name: true },
      },
      manager: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
        },
      },
    },
    orderBy: { firstName: "asc" },
  });

  // Never expose salary data to unauthorized roles.
  if (canSeePay) return employees;

  return employees.map(({ monthlySalary, ...employee }) => employee);
}

export async function createEmployee(
  companyId: string,
  input: z.infer<typeof employeeInput>,
) {
  if (input.locationId) {
    const location = await db.location.findFirst({
      where: { id: input.locationId, companyId },
      select: { id: true },
    });

    if (!location) {
      throw new ApiError(400, "Invalid location selected");
    }
  }

  if (input.departmentId) {
    const department = await db.department.findFirst({
      where: { id: input.departmentId, companyId },
      select: { id: true },
    });

    if (!department) {
      throw new ApiError(400, "Invalid department selected");
    }
  }

  return db.employee.create({
    data: {
      ...input,
      companyId,
    },
  });
}

export const employeeUpdateInput = employeeInput
  .partial()
  .refine(
    (input) => Object.keys(input).length > 0,
    "At least one field must be provided",
  );

export async function updateEmployee(
  companyId: string,
  employeeId: string,
  input: z.infer<typeof employeeUpdateInput>,
) {
  // Find the employee inside the active organization.
  const existingEmployee = await db.employee.findFirst({
    where: {
      id: employeeId,
      companyId,
    },
    select: { id: true },
  });

  if (!existingEmployee) {
    throw new ApiError(404, "Employee not found");
  }

  // Validate that the selected location belongs to this organization.
  if (input.locationId) {
    const location = await db.location.findFirst({
      where: {
        id: input.locationId,
        companyId,
      },
      select: { id: true },
    });

    if (!location) {
      throw new ApiError(400, "Invalid location selected");
    }
  }

  // Validate that the selected department belongs to this organization.
  if (input.departmentId) {
    const department = await db.department.findFirst({
      where: {
        id: input.departmentId,
        companyId,
      },
      select: { id: true },
    });

    if (!department) {
      throw new ApiError(400, "Invalid department selected");
    }
  }

  // Update only the employee belonging to the active organization.
  const result = await db.employee.updateMany({
    where: {
      id: employeeId,
      companyId,
    },
    data: input,
  });

  if (result.count === 0) {
    throw new ApiError(404, "Employee not found");
  }

  const updatedEmployee = await db.employee.findFirst({
    where: {
      id: employeeId,
      companyId,
    },
    include: {
      location: {
        select: { id: true, name: true },
      },
      department: {
        select: { id: true, name: true },
      },
      manager: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
        },
      },
    },
  });

  if (!updatedEmployee) {
    throw new ApiError(404, "Employee not found");
  }

  return updatedEmployee;
}
