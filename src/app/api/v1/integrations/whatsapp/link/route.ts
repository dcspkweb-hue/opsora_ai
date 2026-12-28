import { route } from "@/server/http";
import { startLink, stopLink } from "@/modules/integrations/whatsapp/service";

/** Ask for a QR code to link this person's phone. */
export const POST = route(async ({ session }) => startLink(session), { minRole: "MANAGER" });
/** Unlink this person's phone. */
export const DELETE = route(async ({ session }) => stopLink(session), { minRole: "MANAGER" });
