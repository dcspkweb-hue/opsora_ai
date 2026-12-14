import { route } from "@/server/http";
import { askOra, chatInput } from "@/modules/ai/service";

/** Ora copilot — POST /api/v1/ai/chat { message } (manager+) */
export const POST = route(
  async ({ req, session }) => {
    const { message, history } = chatInput.parse(await req.json());
    return askOra(session, message, history);
  },
  { minRole: "MANAGER" },
);
