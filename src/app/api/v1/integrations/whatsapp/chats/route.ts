import { route } from "@/server/http";
import { chatFilter, listChats } from "@/modules/integrations/whatsapp/service";

export const GET = route(async ({ req, session }) => {
  const url = new URL(req.url);
  return listChats(session, chatFilter.parse(url.searchParams.get("filter") ?? "all"), url.searchParams.get("q") ?? "");
}, { minRole: "MANAGER" });
