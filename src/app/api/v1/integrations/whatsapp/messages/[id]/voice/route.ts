import { route } from "@/server/http";
import { voiceOf } from "@/modules/integrations/whatsapp/service";

/** Plays a voice message in the inbox. Only the person whose chat it is can hear it. */
export const GET = route<{ id: string }>(async ({ session, params }) => {
  const { data, mime } = await voiceOf(session, params.id);
  return new Response(new Blob([data], { type: mime }), { headers: { "content-type": mime, "cache-control": "private, max-age=3600" } });
}, { minRole: "MANAGER" });
