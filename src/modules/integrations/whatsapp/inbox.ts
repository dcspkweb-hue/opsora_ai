/** Brings what happens on a linked phone into Opsora. Worker only. Chats stay private to the person who linked. */
import type { Prisma } from "@/generated/prisma/client";
import type { WaDelivery } from "@/generated/prisma/enums";
import { db } from "@/server/db";
import { missedCall, type Sound } from "./answer";
import { cleanPhone, HISTORY, REPLIED, saysStop } from "./rules";

type Tx = Prisma.TransactionClient;
export type Arrived = { phone: string; name: string; waId: string; fromMe: boolean; body: string; sound?: Sound; at: Date };
export type OldChat = { phone: string; name: string; messages: { waId: string; fromMe: boolean; body: string; at: Date }[] };
type Link = { id: string; companyId: string; number: string | null; status: string; aiMode: string; historyAi: boolean };

/** Runs `work` while holding this link's row, so two messages of one phone are never saved at the same time. */
async function inLink<T>(linkId: string, work: (tx: Tx, link: Link) => Promise<T>) {
  return db.$transaction(
    async (tx) => {
      const [link] = await tx.$queryRaw<Link[]>`SELECT "id", "companyId", "number", "status"::text AS "status", "aiMode"::text AS "aiMode", "historyAi" FROM "WhatsAppLink" WHERE "id" = ${linkId} FOR UPDATE`;
      if (!link) throw new Error("The link is gone");
      return work(tx, link);
    },
    { timeout: 20_000, maxWait: 15_000 },
  );
}
const live = (link: Link) => link.status === "CONNECTED" && !!link.number;
const chatOf = (tx: Tx, link: Link, phone: string, name = "") =>
  tx.waChat.upsert({
    where: { linkId_number_phone: { linkId: link.id, number: link.number!, phone } },
    create: { companyId: link.companyId, linkId: link.id, number: link.number!, phone, name: name.trim().slice(0, 100) },
    update: {},
  });

/** Null when nothing was saved. `answer` is true for a new message from the contact. */
export async function saveArrived(linkId: string, m: Arrived): Promise<{ chatId: string; messageId: string; answer: boolean } | null> {
  const phone = cleanPhone(m.phone);
  if (!phone || !m.body) return null;
  return inLink(linkId, async (tx, link) => {
    if (!live(link) || phone === link.number) return null;
    const chat = await chatOf(tx, link, phone, m.fromMe ? "" : m.name);
    if (await tx.waMessage.findUnique({ where: { chatId_waId: { chatId: chat.id, waId: m.waId } } })) return null;
    const voice = m.sound ? { voice: m.sound.data, voiceMime: m.sound.mime } : {};
    if (m.fromMe) {
      // Written on the phone itself: the AI must not talk over the person.
      const message = await tx.waMessage.create({ data: { chatId: chat.id, waId: m.waId, author: "PERSON", body: m.body, at: m.at, delivery: "SENT", ...voice } });
      await tx.waChat.update({ where: { id: chat.id }, data: { draft: null, unread: 0, lastMessageAt: m.at, handover: REPLIED } });
      return { chatId: chat.id, messageId: message.id, answer: false };
    }
    const message = await tx.waMessage.create({ data: { chatId: chat.id, waId: m.waId, author: "CONTACT", body: m.body, at: m.at, ...voice } });
    await tx.waChat.update({
      where: { id: chat.id },
      data: { contactWrote: true, lastMessageAt: m.at, draft: null, unread: { increment: 1 }, followUps: 0, ...(saysStop(m.body) ? { noFollowUps: true } : {}), ...(!chat.name && m.name.trim() ? { name: m.name.trim().slice(0, 100) } : {}) },
    });
    return { chatId: chat.id, messageId: message.id, answer: true };
  });
}

/**
 * The chats from before the phone was linked, all at once: the database may be far away. Nobody answers these
 * messages, and unless the user allowed it, the AI stays off in these chats (they may be private ones).
 */
export async function saveHistory(linkId: string, chats: OldChat[]) {
  const byPhone = new Map<string, OldChat>();
  for (const c of chats) {
    const phone = cleanPhone(c.phone);
    if (!phone || !c.messages.length) continue;
    const before = byPhone.get(phone);
    byPhone.set(phone, { phone, name: c.name.trim().slice(0, 100) || before?.name || "", messages: [...(before?.messages ?? []), ...c.messages] });
  }
  const old = [...byPhone.values()].map((c) => ({ ...c, messages: c.messages.sort((a, b) => a.at.getTime() - b.at.getTime()).slice(-HISTORY.messages) }));
  if (!old.length) return 0;
  return inLink(linkId, async (tx, link) => {
    if (!live(link)) return 0;
    const mine = old.filter((c) => c.phone !== link.number);
    if (!mine.length) return 0;
    const last = (c: OldChat) => c.messages.at(-1)!.at;
    await tx.waChat.createMany({
      data: mine.map((c) => ({ companyId: link.companyId, linkId, number: link.number!, phone: c.phone, name: c.name, lastMessageAt: last(c), ...(link.historyAi ? {} : { aiMode: "OFF" as const }) })),
      skipDuplicates: true,
    });
    const ids = new Map((await tx.waChat.findMany({ where: { linkId, number: link.number!, phone: { in: mine.map((c) => c.phone) } }, select: { id: true, phone: true } })).map((c) => [c.phone, c.id]));
    await tx.waMessage.createMany({
      data: mine.flatMap((c) => c.messages.map((m) => ({ chatId: ids.get(c.phone)!, waId: m.waId, author: m.fromMe ? ("PERSON" as const) : ("CONTACT" as const), body: m.body, at: m.at, delivery: m.fromMe ? ("SENT" as const) : null }))),
      skipDuplicates: true,
    });
    const wrote = mine.filter((c) => c.messages.some((m) => !m.fromMe)).map((c) => ids.get(c.phone)!);
    if (wrote.length) await tx.waChat.updateMany({ where: { id: { in: wrote } }, data: { contactWrote: true } });
    // Later parts of the history may bring newer messages of a chat that is already here.
    const chatIds = [...ids.values()];
    await tx.$executeRaw`UPDATE "WaChat" c SET "lastMessageAt" = m.at FROM (SELECT "chatId", max("at") AS at FROM "WaMessage" WHERE "chatId" = ANY(${chatIds}) GROUP BY 1) m WHERE m."chatId" = c."id" AND m.at > c."lastMessageAt"`;
    return mine.length;
  });
}

/** Names for chats that still have none. A name from the phone's own contact list replaces the one people gave themselves. */
export async function saveNames(linkId: string, contacts: { phone: string; name: string; own: boolean }[]) {
  const names = new Map(
    contacts.flatMap((c) => {
      const phone = cleanPhone(c.phone);
      const name = c.name.trim().slice(0, 100);
      return phone && name.length > 1 ? [[phone, { name, own: c.own }] as const] : [];
    }),
  );
  if (!names.size) return 0;
  const rows = (await db.waChat.findMany({ where: { linkId, phone: { in: [...names.keys()] } }, select: { id: true, phone: true, name: true } })).filter((c) => {
    const n = names.get(c.phone)!;
    return n.name !== c.name && (!c.name || n.own);
  });
  if (rows.length) await db.$transaction(rows.map((c) => db.waChat.updateMany({ where: { id: c.id, name: c.name }, data: { name: names.get(c.phone)!.name } })));
  return rows.length;
}

/** The chat with a caller, or null when the phone is not linked any more. */
export async function callChat(linkId: string, number: string) {
  const phone = cleanPhone(number);
  if (!phone) return null;
  return inLink(linkId, async (tx, link) => (live(link) && phone !== link.number ? chatOf(tx, link, phone) : null));
}
/** Saves a missed call. Returns the message that still needs its sound, if the AI answers with a voice message. */
export async function saveMissedCall(linkId: string, number: string, fresh: boolean): Promise<string | null> {
  const phone = cleanPhone(number);
  if (!phone) return null;
  return inLink(linkId, async (tx, link) => (live(link) && phone !== link.number ? missedCall(tx, (await chatOf(tx, link, phone)).id, fresh) : null));
}
export async function saveAnsweredCall(linkId: string, number: string, seconds: number, at: Date) {
  const phone = cleanPhone(number);
  if (!phone) return;
  await inLink(linkId, async (tx, link) => {
    if (!live(link) || phone === link.number) return;
    const chat = await chatOf(tx, link, phone);
    await tx.waCall.create({ data: { companyId: link.companyId, linkId, chatId: chat.id, seconds, at, summary: "Answered on the phone" } });
  });
}

const order: WaDelivery[] = ["SENDING", "SENT", "DELIVERED", "READ"];
/** News about a sent message. Late news never turns "read" back into "sent". */
export async function saveDelivery(linkId: string, waId: string, delivery: WaDelivery) {
  const from = delivery === "FAILED" ? (["SENDING", "SENT"] as WaDelivery[]) : order.slice(0, order.indexOf(delivery));
  await db.waMessage.updateMany({ where: { waId, chat: { linkId }, delivery: { in: from } }, data: { delivery } });
}
