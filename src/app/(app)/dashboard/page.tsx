import type { Metadata } from "next";
import { getDashboard } from "@/modules/insights/service";
import { CommandCentre } from "@/components/dashboard/CommandCentre";
import { PageTitle } from "@/components/layout/PageTitle";

export const metadata: Metadata = { title: "Command Centre" };

export default async function DashboardPage() {
  const data = await getDashboard();
  return (
    <>
      <PageTitle title="Command Centre" subtitle={`Live view of ${data.company} · every team, every branch`} />
      <CommandCentre data={data} />
    </>
  );
}
