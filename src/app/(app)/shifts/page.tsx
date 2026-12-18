
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageTitle } from "@/components/layout/PageTitle";
import { ShiftsView } from "@/components/modules/shifts/ShiftsView";
import { getShiftsBoard } from "@/modules/shifts/service";
import { modules } from "@/config/brand";
import { getSession, hasFeature, hasRole } from "@/server/auth/session";
import { FeatureOff } from "@/components/layout/FeatureOff";
import { db } from "@/server/db";
import { LiveAttendance } from "@/components/modules/attendance/LiveAttendance";

export const instant = false;
export const metadata: Metadata = { title: modules.shifts.label };

function getDateKey(date: Date, timezone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const getPart = (type: string) =>
    parts.find((part) => part.type === type)?.value ?? "";

  return `${getPart("year")}-${getPart("month")}-${getPart("day")}`;
}

function addCalendarDays(dateKey: string, days: number) {
  const [year, month, day] = dateKey.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));

  return [
    date.getUTCFullYear(),
    String(date.getUTCMonth() + 1).padStart(2, "0"),
    String(date.getUTCDate()).padStart(2, "0"),
  ].join("-");
}

function getZonedDayStart(dateKey: string, timezone: string) {
  const [year, month, day] = dateKey.split("-").map(Number);
  const approximate = Date.UTC(year, month - 1, day);

  let low = approximate - 36 * 60 * 60 * 1000;
  let high = approximate + 36 * 60 * 60 * 1000;

  while (getDateKey(new Date(low), timezone) >= dateKey) {
    low -= 24 * 60 * 60 * 1000;
  }

  while (getDateKey(new Date(high), timezone) < dateKey) {
    high += 24 * 60 * 60 * 1000;
  }

  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2);

    if (getDateKey(new Date(middle), timezone) >= dateKey) {
      high = middle;
    } else {
      low = middle;
    }
  }

  return new Date(high);
}

function getCurrentCompanyWeek(timezone: string) {
  const todayKey = getDateKey(new Date(), timezone);
  const [year, month, day] = todayKey.split("-").map(Number);

  const weekday = new Date(
    Date.UTC(year, month - 1, day),
  ).getUTCDay();

  // Monday is the first day of the roster week.
  const daysSinceMonday = (weekday + 6) % 7;

  const mondayKey = addCalendarDays(todayKey, -daysSinceMonday);
  const nextMondayKey = addCalendarDays(mondayKey, 7);

  return {
    from: getZonedDayStart(mondayKey, timezone),
    to: getZonedDayStart(nextMondayKey, timezone),
  };
}

export default async function ShiftsPage() {
  const session = await getSession();

  if (!session) {
    redirect("/login");
  }

  if (!hasFeature(session, "shifts")) {
    return <FeatureOff feature="shifts" canManage={hasRole(session, "ADMIN")} />;
  }

  const company = await db.company.findUnique({
    where: { id: session.companyId },
    select: { timezone: true },
  });

  if (!company) {
    redirect("/dashboard");
  }

  const timezone = company.timezone || "Asia/Karachi";
  const { from, to } = getCurrentCompanyWeek(timezone);

  const data = await getShiftsBoard(
    session.companyId,
    session.userId,
    session.role,
    session.employeeId,
    from,
    to,
  );

  return (
    <>
      <LiveAttendance />
      <PageTitle
        eyebrow={modules.shifts.name}
        title={modules.shifts.label}
        subtitle="Build, publish and fill shifts in minutes. Know who is actually on site."
      />

      <ShiftsView
        data={data}
        canSelfClockIn={Boolean(session.employeeId)}
        canManage={session.role !== "EMPLOYEE"}
      />
    </>
  );
}
