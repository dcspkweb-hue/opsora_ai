import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AcademyManageView } from "@/components/modules/academy/AcademyManageView";
import { listCourses } from "@/modules/academy/service";
import { getSession, hasFeature, hasRole } from "@/server/auth/session";
import { FeatureOff } from "@/components/layout/FeatureOff";

export const metadata: Metadata = {
    title: "Manage Academy",
};
export const instant = false;

export default async function AcademyManagePage() {
    const session = await getSession();

    if (!session) {
        redirect("/login");
    }

    if (!hasFeature(session, "academy")) {
      return <FeatureOff feature="academy" canManage={hasRole(session, "ADMIN")} />;
    }

    if (session.role !== "OWNER" && session.role !== "ADMIN") {
        redirect("/academy");
    }

    const courses = await listCourses(session);

    return <AcademyManageView courses={courses} />;
}