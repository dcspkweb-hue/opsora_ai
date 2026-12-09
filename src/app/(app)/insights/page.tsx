import type { Metadata } from "next";
import { PageTitle } from "@/components/layout/PageTitle";
import { InsightsView } from "@/components/modules/insights/InsightsView";
import { getDashboard } from "@/modules/insights/service";
import { branchScoresDemo, drillDemo, overtimeHeatDemo } from "@/modules/insights/demo-analytics";
import { modules } from "@/config/brand";

export const metadata: Metadata = { title: modules.insights.label };

export default async function InsightsPage() {
  const data = await getDashboard();
  return (
    <>
      <PageTitle eyebrow={modules.insights.name} title={modules.insights.label} subtitle="How every branch and team is performing right now." />
      <InsightsView data={data} branches={branchScoresDemo} heat={overtimeHeatDemo} drill={drillDemo} />
    </>
  );
}
