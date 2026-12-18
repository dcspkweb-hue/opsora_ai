
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getDashboard } from "@/modules/insights/service";
import { CommandCentre } from "@/components/dashboard/CommandCentre";
import { PageTitle } from "@/components/layout/PageTitle";
import { LiveAttendance } from "@/components/modules/attendance/LiveAttendance";
import { getSession, hasRole } from "@/server/auth/session";

export const metadata: Metadata = { title: "Command Centre" };
export const instant = false;

export default async function DashboardPage() {
  const session = await getSession();

  if (!session) {
    redirect("/login");
  }

  if (!hasRole(session, "MANAGER")) {
    redirect("/people");
  }

  // const data = await getDashboard();
  const data = await getDashboard(session);

  return (
    <>
      <LiveAttendance />
      <PageTitle
        title="Command Centre"
        subtitle={`Live view of ${data.company} · every team, every branch`}
      />
      <CommandCentre data={data} />
    </>
  );
}
