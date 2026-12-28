import { route } from "@/server/http";
import { stopLink } from "@/modules/integrations/whatsapp/service";

/** An owner or admin unlinks someone's phone. They never see that person's chats. */
export const DELETE = route<{ id: string }>(async ({ session, params }) => stopLink(session, params.id), { minRole: "ADMIN" });
