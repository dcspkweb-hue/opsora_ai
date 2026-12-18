import { route } from "@/server/http";
import { readRoomAsOwner } from "@/modules/chat/service";

/** GET: one conversation, read-only, for the owner. Each read is audited. */
export const GET = route<{ id: string }>(async ({ session, params }) => readRoomAsOwner(session, params.id), { minRole: "OWNER" });
