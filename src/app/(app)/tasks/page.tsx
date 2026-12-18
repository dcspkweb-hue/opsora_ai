import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageTitle } from "@/components/layout/PageTitle";
import { FeatureOff } from "@/components/layout/FeatureOff";
import { TasksView } from "@/components/modules/tasks/TasksView";
import { getSession, hasFeature, hasRole } from "@/server/auth/session";
import { listBoards } from "@/modules/tasks/service";
import { companyPeople } from "@/modules/work/people";

export const metadata: Metadata = { title: "Task boards" };
export const instant = false;

export default async function TasksPage({ searchParams }: { searchParams: Promise<{ board?: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!hasFeature(session, "tasks")) return <FeatureOff feature="tasks" canManage={hasRole(session, "ADMIN")} />;

  const [{ board }, boards, people] = await Promise.all([searchParams, listBoards(session), companyPeople(session.companyId)]);

  return (
    <>
      <PageTitle eyebrow="Opsora Teamwork" title="Task boards" subtitle="Who is working on what, what's left, and what to start next. Ora works out the progress." />
      <TasksView boards={boards} people={people} canCreate={hasRole(session, "MANAGER")} me={session.userId} initialBoardId={board?.trim() || null} />
    </>
  );
}
