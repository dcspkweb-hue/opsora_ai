import "server-only";
import { createHash } from "node:crypto";
import type { Role } from "@/generated/prisma/enums";
import { db } from "@/server/db";

/** Only recent activity matters for "did anything change?". */
const WINDOW_MS = 3 * 24 * 60 * 60 * 1000;

/**
 * A short, opaque fingerprint of the attendance the caller is allowed to see.
 * It changes whenever a clock-in or clock-out lands (web, mobile or a
 * biometric punch) or an attendance exception is raised or updated, so open
 * pages can refresh within seconds. It reveals nothing but "changed / not
 * changed", and is scoped exactly like the attendance records themselves:
 * employees see their own, managers their branches, admins and owners all.
 */
export async function attendanceFingerprint(
  companyId: string,
  userId: string,
  role: Role,
  employeeId: string | null,
) {
  let allowedLocationIds: string[] | null = null;

  if (role === "MANAGER") {
    const scopes = await db.managerScope.findMany({
      where: { userId, location: { companyId } },
      select: { locationId: true },
    });
    allowedLocationIds = scopes.map((scope) => scope.locationId);
  }

  const since = new Date(Date.now() - WINDOW_MS);

  const attendanceWhere = {
    companyId,
    clockIn: { gte: since },
    ...(role === "EMPLOYEE" ? { employeeId: employeeId ?? "__no_employee__" } : {}),
    ...(allowedLocationIds !== null ? { employee: { locationId: { in: allowedLocationIds } } } : {}),
  };

  const [attendance, exceptions] = await Promise.all([
    db.attendance.aggregate({
      where: attendanceWhere,
      _count: { _all: true },
      _max: { clockIn: true, clockOut: true },
    }),
    role === "EMPLOYEE"
      ? null
      : db.attendanceException.aggregate({
          where: {
            companyId,
            updatedAt: { gte: since },
            ...(allowedLocationIds !== null
              ? { employee: { is: { locationId: { in: allowedLocationIds } } } }
              : {}),
          },
          _count: { _all: true },
          _max: { updatedAt: true },
        }),
  ]);

  // Clocked-out records don't move clockIn, so count open ones as well.
  const open = await db.attendance.count({ where: { ...attendanceWhere, clockOut: null } });

  const raw = [
    attendance._count._all,
    open,
    attendance._max.clockIn?.getTime() ?? 0,
    attendance._max.clockOut?.getTime() ?? 0,
    exceptions?._count._all ?? 0,
    exceptions?._max.updatedAt?.getTime() ?? 0,
  ].join(":");

  return { version: createHash("sha256").update(`${companyId}:${userId}:${raw}`).digest("hex").slice(0, 16) };
}
