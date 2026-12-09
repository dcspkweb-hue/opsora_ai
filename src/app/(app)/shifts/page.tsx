
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageTitle } from "@/components/layout/PageTitle";
import { ShiftsView } from "@/components/modules/shifts/ShiftsView";
import { getShiftsBoard } from "@/modules/shifts/service";
import { modules } from "@/config/brand";
import { getSession } from "@/server/auth/session";

export const instant = false;
export const metadata: Metadata = { title: modules.shifts.label };

function getCurrentPakistanWeek() {
  const now = new Date();

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Karachi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);

  const getPart = (type: string) =>
    Number(parts.find((part) => part.type === type)?.value);

  const year = getPart("year");
  const month = getPart("month");
  const day = getPart("day");

  const weekday = new Date(
    Date.UTC(year, month - 1, day),
  ).getUTCDay();

  // Monday is the first day of the roster week.
  const daysSinceMonday = (weekday + 6) % 7;

  // Pakistan is UTC+5. These are UTC instants representing
  // midnight in Pakistan, suitable for the database range.
  const from = new Date(
    Date.UTC(year, month - 1, day - daysSinceMonday, -5),
  );

  const to = new Date(from.getTime() + 7 * 86400000);

  return { from, to };
}

export default async function ShiftsPage() {
  const session = await getSession();

  if (!session) {
    redirect("/login");
  }

  const { from, to } = getCurrentPakistanWeek();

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
      <PageTitle
        eyebrow={modules.shifts.name}
        title={modules.shifts.label}
        subtitle="Build, publish and fill shifts in minutes. Know who is actually on site."
      />

      <ShiftsView
        data={data}
        canSelfClockIn={Boolean(session.employeeId)}
      />
    </>
  );
}