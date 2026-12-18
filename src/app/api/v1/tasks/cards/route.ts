import { route } from "@/server/http";
import { createCard, createCardInput } from "@/modules/tasks/service";

/** POST: add a card to a board the user is a member of. */
export const POST = route(async ({ req, session }) => createCard(session, createCardInput.parse(await req.json())));
