import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageTitle } from "@/components/layout/PageTitle";
import { FeatureOff } from "@/components/layout/FeatureOff";
import { ChatView } from "@/components/modules/chat/ChatView";
import { getSession, hasFeature, hasRole } from "@/server/auth/session";
import { listRooms } from "@/modules/chat/service";
import { companyPeople, peopleWithoutLogin } from "@/modules/work/people";

export const metadata: Metadata = { title: "Team chat" };
export const instant = false;

export default async function ChatPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!hasFeature(session, "chat")) return <FeatureOff feature="chat" canManage={hasRole(session, "ADMIN")} />;

  const [rooms, people] = await Promise.all([listRooms(session), companyPeople(session.companyId)]);
  const pending = await peopleWithoutLogin(session.companyId, people.map((p) => p.userId));

  return (
    <>
      <PageTitle eyebrow="Opsora Teamwork" title="Team chat" subtitle="Private one-to-one and group conversations. Only the people in a chat can read it." />
      <ChatView rooms={rooms} people={people.filter((p) => p.userId !== session.userId)} isOwner={session.role === "OWNER"} pending={pending} company={session.company} />
    </>
  );
}
