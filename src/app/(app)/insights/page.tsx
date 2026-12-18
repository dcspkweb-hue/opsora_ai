import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageTitle } from "@/components/layout/PageTitle";
import { InsightsView } from "@/components/modules/insights/InsightsView";
import { getDashboard } from "@/modules/insights/service";
import { modules } from "@/config/brand";
import { getSession, hasRole, hasFeature } from "@/server/auth/session";
import { FeatureOff } from "@/components/layout/FeatureOff";
import { LiveAttendance } from "@/components/modules/attendance/LiveAttendance";

export const metadata: Metadata = { title: modules.insights.label };
export const instant = false;

export default async function InsightsPage() {
  const session = await getSession();

  if (!session) {
    redirect("/login");
  }

  if (!hasFeature(session, "insights")) {
    return <FeatureOff feature="insights" canManage={hasRole(session, "ADMIN")} />;
  }

  if (!hasRole(session, "MANAGER")) {
    redirect("/people");
  }

  const data = await getDashboard(session);

  return (
    <>
      <LiveAttendance />
      <PageTitle
        eyebrow={modules.insights.name}
        title={modules.insights.label}
        subtitle={`Live analytics for ${data.company}. Showing branches available to your role.`}
      />
      <InsightsView data={data} />
    </>
  );
}