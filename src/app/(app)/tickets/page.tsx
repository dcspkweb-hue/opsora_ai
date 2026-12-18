import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageTitle } from "@/components/layout/PageTitle";
import { FeatureOff } from "@/components/layout/FeatureOff";
import { TicketsView } from "@/components/modules/tickets/TicketsView";
import { getSession, hasFeature, hasRole } from "@/server/auth/session";
import { listTickets } from "@/modules/tickets/service";
import { companyPeople, peopleWithoutLogin } from "@/modules/work/people";
import { db } from "@/server/db";
import { visibleBoards } from "@/modules/tasks/service";

export const metadata: Metadata = { title: "Tickets" };
export const instant = false;

export default async function TicketsPage({ searchParams }: { searchParams: Promise<{ ticket?: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!hasFeature(session, "tickets")) return <FeatureOff feature="tickets" canManage={hasRole(session, "ADMIN")} />;

  const [{ ticket }, tickets, people, cards] = await Promise.all([
    searchParams,
    listTickets(session),
    companyPeople(session.companyId),
    // Task cards this user can link a ticket to (only boards they can see).
    hasFeature(session, "tasks")
      ? db.taskCard.findMany({ where: { companyId: session.companyId, status: { not: "DONE" }, board: visibleBoards(session) }, orderBy: { updatedAt: "desc" }, take: 100, select: { id: true, title: true, board: { select: { name: true } } } })
      : Promise.resolve([]),
  ]);

  const pending = await peopleWithoutLogin(session.companyId, people.map((p) => p.userId));

  return (
    <>
      <PageTitle eyebrow="Opsora Teamwork" title="Tickets" subtitle="Raise a request, name who should handle it, and follow it to done. Ora tracks the progress." />
      <TicketsView
        tickets={tickets}
        people={people}
        pending={pending}
        cards={cards.map((c) => ({ id: c.id, label: `${c.title} · ${c.board.name}` }))}
        me={session.userId}
        isManager={hasRole(session, "MANAGER")}
        initialTicketId={ticket?.trim() || null}
      />
    </>
  );
}
