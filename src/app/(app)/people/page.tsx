
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageTitle } from "@/components/layout/PageTitle";
import { PeopleView } from "@/components/modules/people/PeopleView";
import { modules } from "@/config/brand";
import { getSession, hasFeature, hasRole } from "@/server/auth/session";
import { FeatureOff } from "@/components/layout/FeatureOff";
import { listEmployees } from "@/modules/people/service";
import { db } from "@/server/db";
import type { EmployeeStatus, Person } from "@/modules/people/types";
import { listLeaveRequests } from "@/modules/people/leave-service";
import type { LeaveRequest, LeaveType } from "@/modules/people/types";

export const instant = false;
export const metadata: Metadata = { title: modules.people.label };

function formatLeaveDate(date: Date) {
  return new Intl.DateTimeFormat("en-PK", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

function calculateLeaveDays(startDate: Date, endDate: Date) {
  const start = Date.UTC(
    startDate.getUTCFullYear(),
    startDate.getUTCMonth(),
    startDate.getUTCDate(),
  );

  const end = Date.UTC(
    endDate.getUTCFullYear(),
    endDate.getUTCMonth(),
    endDate.getUTCDate(),
  );

  return Math.floor((end - start) / 86400000) + 1;
}

export default async function PeoplePage() {
  const session = await getSession();

  if (!session) {
    redirect("/login");
  }

  if (!hasFeature(session, "people")) {
    return <FeatureOff feature="people" canManage={hasRole(session, "ADMIN")} />;
  }

  const canSeePay =
    session.role === "OWNER" || session.role === "ADMIN";

  const canManageLeave = ["OWNER", "ADMIN", "MANAGER"].includes(
    session.role,
  );

  const managerLocationIds =
    session.role === "MANAGER"
      ? (
        await db.managerScope.findMany({
          where: {
            userId: session.userId,
            location: { companyId: session.companyId },
          },
          select: { locationId: true },
        })
      ).map((scope) => scope.locationId)
      : [];

  const [employees, locations, departments, leaveRequests, employeeDocuments] =
    await Promise.all([
      listEmployees(
        session.companyId,
        undefined,
        session.role,
        session.userId,
        session.employeeId ?? undefined,
      ),

      session.role === "EMPLOYEE"
        ? Promise.resolve([])
        : db.location.findMany({
          where: {
            companyId: session.companyId,
            ...(session.role === "MANAGER"
              ? { id: { in: managerLocationIds } }
              : {}),
          },
          select: { id: true, name: true },
          orderBy: { name: "asc" },
        }),

      session.role === "EMPLOYEE"
        ? Promise.resolve([])
        : db.department.findMany({
          where: {
            companyId: session.companyId,
            ...(session.role === "MANAGER"
              ? {
                employees: {
                  some: {
                    companyId: session.companyId,
                    locationId: { in: managerLocationIds },
                  },
                },
              }
              : {}),
          },
          select: { id: true, name: true },
          orderBy: { name: "asc" },
        }),

      listLeaveRequests(
        session.companyId,
        session.role,
        session.userId,
        session.employeeId ?? undefined,
      ),
      db.employeeDocument.findMany({
        where: { companyId: session.companyId },
        orderBy: { createdAt: "desc" },
        select: { id: true, employeeId: true, kind: true, fileUrl: true },
      }),
    ]);

  const docsByEmployee = new Map<string, Person["documents"]>();
  for (const doc of employeeDocuments) {
    const list = docsByEmployee.get(doc.employeeId) ?? [];
    list.push({
      id: doc.id,
      name: doc.kind,
      status: doc.fileUrl ? "ok" : "missing",
      note: doc.fileUrl ? "Uploaded" : "Requested",
      fileUrl: doc.fileUrl || undefined,
    });
    docsByEmployee.set(doc.employeeId, list);
  }

  const people: Person[] = employees.map((employee) => ({
    id: employee.id,
    workScheduleId: employee.workScheduleId,
    attendancePolicyId: employee.attendancePolicyId,
    name: `${employee.firstName} ${employee.lastName}`.trim(),
    jobTitle: employee.jobTitle ?? "Not specified",
    branch: employee.location?.name ?? "Not assigned",
    department: employee.department?.name ?? "Not assigned",
    phone: employee.phone ?? "",
    email: employee.email ?? "",
    joined: employee.hireDate.toISOString(),
    status: ({
      ACTIVE: "Active",
      ON_LEAVE: "On leave",
      EXITED: "Exited",
    } as Record<string, EmployeeStatus>)[employee.status],
    manager: employee.manager
      ? `${employee.manager.firstName} ${employee.manager.lastName}`.trim()
      : "Not assigned",
    salaryPKR:
      canSeePay && "monthlySalary" in employee
        ? (employee.monthlySalary as number | null)
        : null,
    leaveLeft: null,
    attendance: null,
    rating: null,
    documents: docsByEmployee.get(employee.id) ?? [],
    avatarUrl: employee.user?.avatarUrl ?? null,
  }));

  const leave: LeaveRequest[] = leaveRequests.map((request) => ({
    id: request.id,
    employee: `${request.employee.firstName} ${request.employee.lastName}`.trim(),
    type: request.type as LeaveType,
    from: formatLeaveDate(request.startDate),
    to: formatLeaveDate(request.endDate),
    days: calculateLeaveDays(request.startDate, request.endDate),
    reason: request.reason ?? "No reason provided",
    status:
      request.status === "PENDING"
        ? "Pending"
        : request.status === "APPROVED"
          ? "Approved"
          : "Rejected",
  }));

  return (
    <>
      <PageTitle
        eyebrow={modules.people.name}
        title={modules.people.label}
        subtitle="The complete employee lifecycle, from hiring to final settlement."
      />

      <PeopleView
        people={people}
        leave={leave}
        canSeePay={canSeePay}
        canManageLeave={canManageLeave}
        canManageEmployees={["OWNER", "ADMIN", "MANAGER"].includes(session.role)}
        canManageAttendanceSettings={["OWNER", "ADMIN"].includes(session.role)}
        locations={locations}
        departments={departments}
      />
    </>
  );
}
