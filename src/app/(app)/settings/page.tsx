
import type { Metadata } from "next";
import { PageTitle } from "@/components/layout/PageTitle";
import { SettingsView } from "@/components/modules/workspace/SettingsView";
import { getSession } from "@/server/auth/session";

export const metadata: Metadata = { title: "Settings" };
export const instant = false;

export default async function SettingsPage({ searchParams }: PageProps<"/settings">) {
  const session = await getSession();
  const { tab, whatsapp } = await searchParams;

  // const canManage =
  //   session?.role === "OWNER" || session?.role === "ADMIN";

  const canManage =
    session?.role === "OWNER" || session?.role === "ADMIN";

  const isOwner = session?.role === "OWNER";
  // Managers also get Integrations (for WhatsApp AI); biometric stays with owners and admins.
  const isManager = canManage || session?.role === "MANAGER";

  return (
    <>
      <PageTitle
        eyebrow="Workspace"
        title="Settings"
        subtitle="Company, branches, roles and integrations."
      />
      <SettingsView canManage={canManage} isManager={isManager} isOwner={isOwner} initialTab={typeof tab === "string" ? tab : undefined} initialWhatsApp={typeof whatsapp === "string" ? whatsapp : undefined} />
    </>
  );
}
