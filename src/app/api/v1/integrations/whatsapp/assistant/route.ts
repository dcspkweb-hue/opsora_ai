import { route } from "@/server/http";
import { assistantInput, updateAssistant } from "@/modules/integrations/whatsapp/service";

export const PUT = route(async ({ req, session }) => updateAssistant(session, assistantInput.parse(await req.json())), { minRole: "ADMIN" });
