import { route } from "@/server/http";
import { getWhatsApp } from "@/modules/integrations/whatsapp/service";

export const GET = route(async ({ session }) => getWhatsApp(session), { minRole: "MANAGER" });
