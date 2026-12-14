
import type { Metadata } from "next";
import { PageTitle } from "@/components/layout/PageTitle";
import { SettingsView } from "@/components/modules/workspace/SettingsView";
import { getSession } from "@/server/auth/session";

export const metadata: Metadata = { title: "Settings" };
export const instant = false;

export default async function SettingsPage() {
  const session = await getSession();

  // const canManage =
  //   session?.role === "OWNER" || session?.role === "ADMIN";

  const canManage =
    session?.role === "OWNER" || session?.role === "ADMIN";

  const isOwner = session?.role === "OWNER";

  return (
    <>
      <PageTitle
        eyebrow="Workspace"
        title="Settings"
        subtitle="Company, branches, roles and integrations."
      />
      <SettingsView canManage={canManage} isOwner={isOwner} />
    </>
  );
}
