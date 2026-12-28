import { route } from "@/server/http";
import { chatUpdateInput, getChat, updateChat } from "@/modules/integrations/whatsapp/service";

export const GET = route<{ id: string }>(async ({ session, params }) => getChat(session, params.id), { minRole: "MANAGER" });
export const PATCH = route<{ id: string }>(async ({ req, session, params }) => updateChat(session, params.id, chatUpdateInput.parse(await req.json())), { minRole: "MANAGER" });
