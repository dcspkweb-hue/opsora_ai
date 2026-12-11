
import "server-only";
import { z } from "zod";
import { db } from "@/server/db";
import { ApiError } from "@/server/http";

type PeopleRole = "OWNER" | "ADMIN" | "MANAGER" | "EMPLOYEE";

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
  q: string | undefined,
  role: PeopleRole,
  userId: string,
  employeeId?: string,
) {
  let locationFilter: string[] | undefined;

  if (role === "MANAGER") {
    locationFilter = await getManagerLocationIds(userId, companyId);
  }

  const where = {
    companyId,
    ...(role === "EMPLOYEE"
      ? { id: employeeId ?? "__no_employee_link__" }
      : {}),
    ...(locationFilter
      ? { locationId: { in: locationFilter } }
      : {}),
    ...(q
      ? {
        OR: [
          { firstName: { contains: q, mode: "insensitive" as const } },
          { lastName: { contains: q, mode: "insensitive" as const } },
          { jobTitle: { contains: q, mode: "insensitive" as const } },
        ],
      }
      : {}),
  };

  const employees = await db.employee.findMany({
    where,
    include: {
      location: { select: { id: true, name: true } },
      department: { select: { id: true, name: true } },
      manager: {
        select: { id: true, firstName: true, lastName: true },
      },
    },
    orderBy: { firstName: "asc" },
  });

  if (canManageAll(role)) return employees;

  return employees.map(({ monthlySalary: _salary, ...employee }) => employee);
}

async function validateLocation(companyId: string, locationId: string) {
  const location = await db.location.findFirst({
    where: { id: locationId, companyId },
    select: { id: true },
  });

  if (!location) {
    throw new ApiError(400, "Invalid location selected");
  }
}

async function validateDepartment(companyId: string, departmentId: string) {
  const department = await db.department.findFirst({
    where: { id: departmentId, companyId },
    select: { id: true },
  });

  if (!department) {
    throw new ApiError(400, "Invalid department selected");
  }
}

export async function createEmployee(
  companyId: string,
  userId: string,
  role: PeopleRole,
  input: z.infer<typeof employeeInput>,
) {
  if (role === "EMPLOYEE") {
    throw new ApiError(403, "You cannot create employees");
  }

  if (input.locationId) {
    await validateLocation(companyId, input.locationId);
  }

  if (input.departmentId) {
    await validateDepartment(companyId, input.departmentId);
  }

  if (role === "MANAGER") {
    const allowedLocations = await getManagerLocationIds(userId, companyId);

    if (!input.locationId || !allowedLocations.includes(input.locationId)) {
      throw new ApiError(403, "You can only add employees to your assigned branches");
    }
  }

  const data = canManageAll(role)
    ? input
    : (({ monthlySalary: _salary, ...safeInput }) => safeInput)(input);

  const employee = await db.employee.create({
    data: { ...data, companyId },
    include: {
      location: { select: { id: true, name: true } },
      department: { select: { id: true, name: true } },
      manager: {
        select: { id: true, firstName: true, lastName: true },
      },
    },
  });

  if (canManageAll(role)) return employee;

  const { monthlySalary: _salary, ...safeEmployee } = employee;
  return safeEmployee;
}

export const employeeUpdateInput = employeeInput
  .partial()
  .refine(
    (input) => Object.keys(input).length > 0,
    "At least one field must be provided",
  );

export async function updateEmployee(
  companyId: string,
  userId: string,
  role: PeopleRole,
  employeeId: string,
  input: z.infer<typeof employeeUpdateInput>,
) {
  if (role === "EMPLOYEE") {
    throw new ApiError(403, "You cannot update employee records");
  }

  const existingEmployee = await db.employee.findFirst({
    where: { id: employeeId, companyId },
    select: { id: true, locationId: true },
  });

  if (!existingEmployee) {
    throw new ApiError(404, "Employee not found");
  }

  if (input.locationId) {
    await validateLocation(companyId, input.locationId);
  }

  if (input.departmentId) {
    await validateDepartment(companyId, input.departmentId);
  }

  if (role === "MANAGER") {
    const allowedLocations = await getManagerLocationIds(userId, companyId);

    if (
      !existingEmployee.locationId ||
      !allowedLocations.includes(existingEmployee.locationId)
    ) {
      throw new ApiError(404, "Employee not found");
    }

    if (
      input.locationId !== undefined &&
      (!input.locationId || !allowedLocations.includes(input.locationId))
    ) {
      throw new ApiError(403, "You can only assign employees to your assigned branches");
    }
  }

  if (!canManageAll(role) && "monthlySalary" in input) {
    throw new ApiError(403, "You cannot change employee salary");
  }

  const result = await db.employee.updateMany({
    where: { id: employeeId, companyId },
    data: input,
  });

  if (result.count === 0) {
    throw new ApiError(404, "Employee not found");
  }

  const updatedEmployee = await db.employee.findFirst({
    where: { id: employeeId, companyId },
    include: {
      location: { select: { id: true, name: true } },
      department: { select: { id: true, name: true } },
      manager: {
        select: { id: true, firstName: true, lastName: true },
      },
    },
  });

  if (!updatedEmployee) {
    throw new ApiError(404, "Employee not found");
  }

  if (canManageAll(role)) return updatedEmployee;

  const { monthlySalary: _salary, ...safeEmployee } = updatedEmployee;
  return safeEmployee;
}
