import { route } from "@/server/http";
import { companyPeople, peopleWithoutLogin } from "@/modules/work/people";

/**
 * GET: everyone in the user's company, for the chat sidebar. Polled, so new
 * employees and newly accepted invitations show up without a reload.
 */
export const GET = route(async ({ session }) => {
  const people = await companyPeople(session.companyId);
  const pending = await peopleWithoutLogin(session.companyId, people.map((p) => p.userId));
  return { people: people.filter((p) => p.userId !== session.userId), pending };
});
