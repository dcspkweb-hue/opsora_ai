import type { Metadata } from "next";
import { PageTitle } from "@/components/layout/PageTitle";
import { AutomationsView } from "@/components/modules/workspace/AutomationsView";
import { redirect } from "next/navigation";
import { FeatureOff } from "@/components/layout/FeatureOff";
import { getSession, hasFeature, hasRole } from "@/server/auth/session";

export const metadata: Metadata = { title: "Automations & AI agents" };
export const instant = false;

export default async function AutomationsPage() {
  const session = await getSession();

  if (!session) redirect("/login");

  if (!hasRole(session, "MANAGER")) redirect("/people");

  if (!hasFeature(session, "automations")) {
    return <FeatureOff feature="automations" canManage={hasRole(session, "ADMIN")} />;
  }

  return (
    <>
      <PageTitle eyebrow="Opsora AI" title="Automations & AI agents" subtitle="No-code When → Then rules and background agents, with a human approving anything important." />
      <AutomationsView />
    </>
  );
}
