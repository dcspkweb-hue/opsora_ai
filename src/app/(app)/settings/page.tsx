import type { Metadata } from "next";
import { PageTitle } from "@/components/layout/PageTitle";
import { SettingsView } from "@/components/modules/workspace/SettingsView";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <>
      <PageTitle eyebrow="Workspace" title="Settings" subtitle="Company, branches, roles and integrations." />
      <SettingsView />
    </>
  );
}
