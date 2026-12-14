import type { Metadata } from "next";
import { PageTitle } from "@/components/layout/PageTitle";
import { AutomationsView } from "@/components/modules/workspace/AutomationsView";

export const metadata: Metadata = { title: "Automations & AI agents" };
export const instant = false;

export default function AutomationsPage() {
  return (
    <>
      <PageTitle eyebrow="Opsora AI" title="Automations & AI agents" subtitle="No-code When → Then rules and background agents, with a human approving anything important." />
      <AutomationsView />
    </>
  );
}
