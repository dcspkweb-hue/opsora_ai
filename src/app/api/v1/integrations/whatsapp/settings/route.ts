import { route } from "@/server/http";
import { linkSettingsInput, updateLinkSettings } from "@/modules/integrations/whatsapp/service";

export const PATCH = route(async ({ req, session }) => updateLinkSettings(session, linkSettingsInput.parse(await req.json())), { minRole: "MANAGER" });
