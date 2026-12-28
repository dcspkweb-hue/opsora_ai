import { route } from "@/server/http";
import { reply, replyInput } from "@/modules/integrations/whatsapp/service";

export const POST = route<{ id: string }>(async ({ req, session, params }) => reply(session, params.id, replyInput.parse(await req.json())), { minRole: "MANAGER" });
