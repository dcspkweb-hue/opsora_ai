/** Messages that wait to be sent from a linked phone. Worker only. */
import { db } from "@/server/db";
import { TOO_OLD_MS } from "./rules";

export type Waiting = Awaited<ReturnType<typeof nextMessages>>[number];

export async function nextMessages(linkIds: string[]) {
  if (!linkIds.length) return [];
  const now = Date.now();
  await db.waMessage.updateMany({ where: { delivery: { in: ["PENDING", "HELD"] }, author: "AI", at: { lt: new Date(now - TOO_OLD_MS.AI) } }, data: { delivery: "FAILED" } });
  await db.waMessage.updateMany({ where: { delivery: "PENDING", author: "PERSON", at: { lt: new Date(now - TOO_OLD_MS.PERSON) } }, data: { delivery: "FAILED" } });
  const found = await db.waMessage.findMany({
    where: { delivery: "PENDING", chat: { linkId: { in: linkIds }, link: { status: "CONNECTED" } } },
    orderBy: { at: "asc" },
    take: 50,
    select: { id: true, waId: true, body: true, voice: true, voiceMime: true, chat: { select: { linkId: true, number: true, phone: true, link: { select: { number: true } } } } },
  });
  // Never from another number than the one the chat belongs to.
  return found.filter((m) => m.chat.number === m.chat.link.number);
}
/** False when the message was taken back or somebody else has it. The id is saved first, so a crash cannot send it twice. */
export async function claim(id: string, waId: string) {
  return (await db.waMessage.updateMany({ where: { id, delivery: "PENDING", chat: { link: { status: "CONNECTED" } } }, data: { delivery: "SENDING", waId } })).count === 1;
}
export const setDelivery = (id: string, delivery: "SENT" | "PENDING" | "FAILED") => db.waMessage.updateMany({ where: { id, delivery: "SENDING" }, data: { delivery } });
/** After a crash: what was being sent goes out again under the same id. */
export async function releaseStuck(linkId: string) {
  const me = await db.whatsAppLink.findUnique({ where: { id: linkId }, select: { number: true } });
  if (me?.number) await db.waMessage.updateMany({ where: { delivery: "SENDING", chat: { linkId, number: me.number } }, data: { delivery: "PENDING" } });
}
