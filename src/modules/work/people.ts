import "server-only";
import { db } from "@/server/db";
import { ApiError } from "@/server/http";

export type CompanyPerson = {
  userId: string;
  name: string;
  role: "OWNER" | "ADMIN" | "MANAGER" | "EMPLOYEE";
  jobTitle: string | null;
  avatarUrl: string | null;
};

/**
 * Everyone who can sign in to this company right now (active membership and active
 * account). Used for pickers and to check ids sent by the browser: nobody outside the
 * company can be added to a board, a chat or a ticket.
 */
export async function companyPeople(companyId: string): Promise<CompanyPerson[]> {
  const rows = await db.organizationMember.findMany({
    where: { companyId, isActive: true, user: { isActive: true } },
    select: {
      role: true,
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          avatarUrl: true,
          employees: { where: { companyId }, select: { firstName: true, lastName: true, jobTitle: true }, take: 1 },
        },
      },
    },
  });
  return rows
    .map(({ role, user }) => {
      const e = user.employees[0];
      const employeeName = e ? `${e.firstName} ${e.lastName}`.trim() : "";
      return {
        userId: user.id,
        name: user.name || employeeName || user.email.split("@")[0],
        role,
        jobTitle: e?.jobTitle ?? null,
        avatarUrl: user.avatarUrl ?? null,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Throws unless every id is an active member of the company. Returns the de-duplicated ids. */
export async function assertCompanyUsers(companyId: string, userIds: string[]) {
  const ids = [...new Set(userIds.filter(Boolean))];
  if (!ids.length) return ids;
  const found = await db.organizationMember.count({
    where: { companyId, isActive: true, userId: { in: ids }, user: { isActive: true } },
  });
  if (found !== ids.length) throw new ApiError(400, "Some of those people aren't in your company.");
  return ids;
}

/** Display names for a set of users, as this company knows them. */
export async function namesFor(companyId: string, userIds: (string | null | undefined)[]) {
  const ids = [...new Set(userIds.filter((x): x is string => !!x))];
  if (!ids.length) return new Map<string, string>();
  const users = await db.user.findMany({
    where: { id: { in: ids } },
    select: { id: true, name: true, email: true, employees: { where: { companyId }, select: { firstName: true, lastName: true }, take: 1 } },
  });
  return new Map(
    users.map((u) => {
      const e = u.employees[0];
      return [u.id, u.name || (e ? `${e.firstName} ${e.lastName}`.trim() : "") || u.email.split("@")[0]];
    }),
  );
}

export type PendingPerson = { employeeId: string; name: string; jobTitle: string | null };

/**
 * Employees in the People directory who can't sign in yet (never invited, or their
 * account isn't an active member). Shown greyed out so everyone in the company is
 * visible, but they can't be messaged or assigned until they have a login.
 */
export async function peopleWithoutLogin(companyId: string, activeUserIds: string[]): Promise<PendingPerson[]> {
  const rows = await db.employee.findMany({
    where: {
      companyId,
      status: { not: "EXITED" },
      OR: [{ userId: null }, { userId: { notIn: activeUserIds.length ? activeUserIds : ["-"] } }],
    },
    select: { id: true, firstName: true, lastName: true, jobTitle: true },
    orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
    take: 500,
  });
  return rows.map((e) => ({ employeeId: e.id, name: `${e.firstName} ${e.lastName}`.trim(), jobTitle: e.jobTitle }));
}
