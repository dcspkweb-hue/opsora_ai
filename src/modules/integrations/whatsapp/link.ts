/** The state of each phone link, as the app shows it. Shared by the worker and the app. */
import type { Prisma } from "@/generated/prisma/client";
import type { WaLinkStatus } from "@/generated/prisma/enums";
import { db } from "@/server/db";
import { cleanPhone } from "./rules";

type Tx = Prisma.TransactionClient;
export const LEASE_MS = 30_000;

/** Only one worker may run. Returns false when another one is alive. */
export async function holdLease(instance: string, can: { ai: boolean; voice: boolean; calls: boolean }) {
  const seenAt = new Date();
  const [row] = await db.$queryRaw<{ instance: string }[]>`
    INSERT INTO "WhatsAppServer" AS s ("id", "instance", "seenAt", "ai", "voice", "calls") VALUES (1, ${instance}, ${seenAt}, ${can.ai}, ${can.voice}, ${can.calls})
    ON CONFLICT ("id") DO UPDATE SET "instance" = ${instance}, "seenAt" = ${seenAt}, "ai" = ${can.ai}, "voice" = ${can.voice}, "calls" = ${can.calls}
    WHERE s."instance" = ${instance} OR s."seenAt" < ${new Date(Date.now() - LEASE_MS)}
    RETURNING "instance"`;
  return !!row;
}
export const dropLease = (instance: string) => db.whatsAppServer.deleteMany({ where: { instance } });

/** What the worker can do right now. Offline when it has not been seen for a while. */
export async function serverState() {
  const row = await db.whatsAppServer.findUnique({ where: { id: 1 } });
  const online = !!row && row.seenAt.getTime() > Date.now() - LEASE_MS;
  return { online, ai: online && row.ai, voice: online && row.voice, calls: online && row.calls, seenAt: row?.seenAt.toISOString() ?? null };
}

export const setLink = (linkId: string, status: WaLinkStatus, more: { qr?: string | null; problem?: string } = {}) =>
  // A link the user is ending must not come back to life. The QR code never outlives its moment.
  db.whatsAppLink.updateMany({ where: { id: linkId, status: { not: "STOPPING" } }, data: { status, qr: null, problem: "", ...more } });

/** The phone is linked. Returns why not when the number cannot be used. */
export async function linked(linkId: string, number: string): Promise<string | null> {
  const phone = cleanPhone(number);
  if (!phone) return "WhatsApp did not give a phone number";
  const other = await db.whatsAppLink.findFirst({ where: { number: phone, NOT: { id: linkId }, status: { in: ["CONNECTED", "RECONNECTING", "SCAN", "WAITING"] } } });
  if (other) return "This number is already linked to another Opsora account";
  const me = await db.whatsAppLink.findUniqueOrThrow({ where: { id: linkId } });
  await db.whatsAppLink.updateMany({
    where: { id: linkId, status: { not: "STOPPING" } },
    data: { number: phone, connectedAt: me.number === phone && me.connectedAt ? me.connectedAt : new Date(), status: "CONNECTED", qr: null, problem: "" },
  });
  return null;
}

/** Nothing of this link goes to a phone any more. */
export async function turnOff(tx: Tx, linkId: string) {
  await tx.waMessage.updateMany({ where: { chat: { linkId }, delivery: { in: ["HELD", "PENDING"] } }, data: { delivery: "FAILED" } });
  await tx.waCall.updateMany({ where: { linkId, state: { not: "DONE" } }, data: { state: "DONE", summary: "Ended: WhatsApp was unlinked" } });
}
/** The link is over: the login is deleted for good. Chats stay, so nothing a person wrote is lost. */
export async function unlinked(linkId: string, problem = "") {
  await db.$transaction(async (tx) => {
    await tx.whatsAppKey.deleteMany({ where: { linkId } });
    await turnOff(tx, linkId);
    await tx.whatsAppLink.updateMany({ where: { id: linkId }, data: { status: "OFF", qr: null, problem, connectedAt: null } });
  });
}
