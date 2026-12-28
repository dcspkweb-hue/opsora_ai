/**
 * Keeps the WhatsApp login of each linked phone in the database, sealed. Whoever has it can read that person's
 * WhatsApp, so only the worker opens it, with WHATSAPP_SECRET (which the web app never has).
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { db } from "@/server/db";

function secret() {
  const value = process.env.WHATSAPP_SECRET ?? "";
  if (value.length < 32) throw new Error("WHATSAPP_SECRET is missing or shorter than 32 characters");
  return createHash("sha256").update(value).digest();
}
/** The link and the key name are part of the check, so a row cannot be moved to someone else. */
export function seal(text: string, place: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", secret(), iv).setAAD(Buffer.from(place));
  const body = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return new Uint8Array(Buffer.concat([iv, cipher.getAuthTag(), body]));
}
export function open(sealed: Uint8Array, place: string) {
  const data = Buffer.from(sealed);
  const plain = createDecipheriv("aes-256-gcm", secret(), data.subarray(0, 12)).setAAD(Buffer.from(place)).setAuthTag(data.subarray(12, 28));
  return Buffer.concat([plain.update(data.subarray(28)), plain.final()]).toString("utf8");
}

export async function readKeys(linkId: string, names: string[]) {
  const rows = await db.whatsAppKey.findMany({ where: { linkId, name: { in: names } } });
  return new Map(rows.map((r) => [r.name, open(r.value, `${linkId}/${r.name}`)]));
}
/** A null value deletes. All or nothing: half a login is a broken one. */
export async function writeKeys(linkId: string, values: Record<string, string | null>) {
  const entries = Object.entries(values);
  const gone = entries.filter(([, v]) => v === null).map(([name]) => name);
  const kept = entries.filter((e): e is [string, string] => e[1] !== null);
  const sealed = kept.map(([name, v]) => Buffer.from(seal(v, `${linkId}/${name}`)));
  await db.$transaction([
    ...(gone.length ? [db.whatsAppKey.deleteMany({ where: { linkId, name: { in: gone } } })] : []),
    // All in one go: linking a phone writes thousands of keys, and the database is far away.
    ...(kept.length
      ? [db.$executeRaw`INSERT INTO "WhatsAppKey" ("linkId", "name", "value") SELECT ${linkId}, k.name, k.value FROM unnest(${kept.map(([name]) => name)}::text[], ${sealed}::bytea[]) AS k(name, value) ON CONFLICT ("linkId", "name") DO UPDATE SET "value" = EXCLUDED."value"`]
      : []),
  ]);
}
export const forgetKeys = (linkId: string) => db.whatsAppKey.deleteMany({ where: { linkId } });
