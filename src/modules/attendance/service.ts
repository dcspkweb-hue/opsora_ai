
import "server-only";
import { z } from "zod";
import type { Role } from "@/generated/prisma/enums";
import { db } from "@/server/db";

export const attendanceFilters = z.object({
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
    employeeId: z.string().min(1).optional(),
    source: z.enum(["web", "mobile", "biometric", "kiosk"]).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(25),
}).refine(
    (filters) => !filters.from || !filters.to || filters.from <= filters.to,
    { message: "Start date must be before or equal to end date." },
);

export type AttendanceFilters = z.infer<typeof attendanceFilters>;

export async function getAttendanceRecords(
    companyId: string,
    userId: string,
    role: Role,
    employeeId: string | null,
    filters: AttendanceFilters,
) {
    let allowedLocationIds: string[] | null = null;

    if (role === "MANAGER") {
        const scopes = await db.managerScope.findMany({
            where: {
                userId,
                location: { companyId },
            },
            select: { locationId: true },
        });

        allowedLocationIds = scopes.map((scope) => scope.locationId);
    }

    const where = {
        companyId,
        ...(filters.from || filters.to
            ? {
                clockIn: {
                    ...(filters.from ? { gte: filters.from } : {}),
                    ...(filters.to ? { lt: filters.to } : {}),
                },
            }
            : {}),
        ...(filters.employeeId ? { employeeId: filters.employeeId } : {}),
        ...(filters.source ? { source: filters.source } : {}),
        ...(allowedLocationIds !== null
            ? { employee: { locationId: { in: allowedLocationIds } } }
            : {}),
        ...(role === "EMPLOYEE"
            ? { employeeId: employeeId ?? "__no_employee__" }
            : {}),
    };

    const [records, total, openCount, lateCount, people] = await Promise.all([
        db.attendance.findMany({
            where,
            include: {
                employee: {
                    select: {
                        id: true,
                        firstName: true,
                        lastName: true,
                        location: {
                            select: { id: true, name: true },
                        },
                    },
                },
                shift: {
                    select: {
                        id: true,
                        startsAt: true,
                        endsAt: true,
                        status: true,
                    },
                },
                _count: {
                    select: { exceptions: true },
                },
            },
            orderBy: { clockIn: "desc" },
            skip: (filters.page - 1) * filters.limit,
            take: filters.limit,
        }),
        db.attendance.count({ where }),
        db.attendance.count({ where: { ...where, status: "OPEN" } }),
        db.attendance.count({ where: { ...where, minutesLate: { gt: 0 } } }),
        db.attendance.groupBy({ by: ["employeeId"], where }),
    ]);

    return {
        records: records.map((record) => ({
            id: record.id,
            employeeId: record.employee.id,
            employeeName: `${record.employee.firstName} ${record.employee.lastName}`.trim(),
            branch: record.employee.location?.name ?? "Unassigned",
            branchId: record.employee.location?.id ?? null,
            clockIn: record.clockIn,
            clockOut: record.clockOut,
            status: record.status,
            minutesLate: record.minutesLate,
            source: record.source,
            shift: record.shift,
            exceptionCount: record._count.exceptions,
        })),
        // Totals for the whole filter, not just the page on screen.
        summary: {
            total,
            open: openCount,
            late: lateCount,
            employees: people.length,
        },
        pagination: {
            page: filters.page,
            limit: filters.limit,
            total,
            totalPages: Math.ceil(total / filters.limit),
        },
    };
}

export async function getAttendanceEmployees(
    companyId: string,
    userId: string,
    role: Role,
) {
    let allowedLocationIds: string[] | null = null;

    if (role === "MANAGER") {
        const scopes = await db.managerScope.findMany({
            where: {
                userId,
                location: { companyId },
            },
            select: { locationId: true },
        });

        allowedLocationIds = scopes.map((scope) => scope.locationId);
    }

    return db.employee.findMany({
        where: {
            companyId,
            ...(allowedLocationIds !== null
                ? { locationId: { in: allowedLocationIds } }
                : {}),
        },
        select: {
            id: true,
            firstName: true,
            lastName: true,
        },
        orderBy: [
            { firstName: "asc" },
            { lastName: "asc" },
        ],
    });
}
