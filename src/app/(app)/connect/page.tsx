import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageTitle } from "@/components/layout/PageTitle";
import { ConnectView } from "@/components/modules/connect/ConnectView";
import { listPosts } from "@/modules/connect/service";
import { getSession } from "@/server/auth/session";
import { db } from "@/server/db";
import { modules } from "@/config/brand";

export const metadata: Metadata = { title: modules.connect.label };

export const instant = false;

export default async function ConnectPage() {
  const session = await getSession();

  if (!session) redirect("/login");

  const [posts, locations] = await Promise.all([
    listPosts(session),
    session.role === "EMPLOYEE"
      ? Promise.resolve([])
      : db.location.findMany({
        where: {
          companyId: session.companyId,
          ...(session.role === "MANAGER"
            ? {
              managers: {
                some: { userId: session.userId },
              },
            }
            : {}),
        },
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      }),
  ]);

  return (
    <>
      <PageTitle
        eyebrow={modules.connect.name}
        title={modules.connect.label}
        subtitle="Company announcements and team communication."
      />
      <ConnectView
        posts={posts}
        locations={locations}
        role={session.role}
      />
    </>
  );
}