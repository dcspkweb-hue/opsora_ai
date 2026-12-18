import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageTitle } from "@/components/layout/PageTitle";
import { AcademyView } from "@/components/modules/academy/AcademyView";
import { listCourses } from "@/modules/academy/service";
import { getSession, hasFeature, hasRole } from "@/server/auth/session";
import { FeatureOff } from "@/components/layout/FeatureOff";
import { modules } from "@/config/brand";

export const metadata: Metadata = { title: modules.academy.label };
export const instant = false;

export default async function AcademyPage() {
  const session = await getSession();

  if (!session) redirect("/login");

  if (!hasFeature(session, "academy")) {
    return <FeatureOff feature="academy" canManage={hasRole(session, "ADMIN")} />;
  }

  const courses = await listCourses(session);

  return (
    <>
      <PageTitle
        eyebrow={modules.academy.name}
        title={modules.academy.label}
        subtitle="Company-wide knowledge transfer and staff training."
      />
      <AcademyView
        courses={courses}
        canManage={session.role === "OWNER" || session.role === "ADMIN"}
      />
    </>
  );
}