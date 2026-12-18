import { route } from "@/server/http";
import { getTicket, updateTicket, updateTicketInput } from "@/modules/tickets/service";

/** GET: the ticket with its comments. PATCH: status, owner or details. */
export const GET = route<{ id: string }>(async ({ session, params }) => getTicket(session, params.id));

export const PATCH = route<{ id: string }>(async ({ req, session, params }) =>
  updateTicket(session, params.id, updateTicketInput.parse(await req.json())),
);
