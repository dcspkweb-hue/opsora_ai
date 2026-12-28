import "server-only";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import { ApiError } from "@/server/http";
import { hasRole, type Session } from "@/server/auth/session";
import { serverState } from "./link";
import { REPLIED, VOICE_NAMES, isClock, maskPhone, needsYou } from "./rules";

/**
 * The web app's side of the WhatsApp AI. Everyone (manager and up) links their own phone and sees only their own
 * chats: not even the owner can read someone else's. Owners and admins set up the company's assistant and can
 * unlink anyone's phone, without seeing their chats.
 */

const linkOf = (s: Session) => db.whatsAppLink.findUnique({ where: { companyId_userId: { companyId: s.companyId, userId: s.userId } } });

export async function getWhatsApp(s: Session) {
  const isAdmin = hasRole(s, "ADMIN");
  const [server, link, assistant, team] = await Promise.all([
    serverState(),
    linkOf(s),
    db.whatsAppAssistant.findUnique({ where: { companyId: s.companyId } }),
    isAdmin
      ? db.whatsAppLink.findMany({ where: { companyId: s.companyId, status: { not: "OFF" } }, orderBy: { updatedAt: "desc" }, select: { id: true, status: true, number: true, connectedAt: true, user: { select: { name: true, email: true } } } })
      : Promise.resolve([]),
  ]);
  const [counts, calls, events] = link
    ? await Promise.all([
        db.waChat.groupBy({ by: ["linkId"], where: { linkId: link.id }, _count: { _all: true }, _sum: { unread: true } }),
        db.waCall.findMany({ where: { linkId: link.id }, orderBy: { at: "desc" }, take: 30, select: { id: true, missed: true, byAi: true, seconds: true, summary: true, at: true, chat: { select: { id: true, name: true, phone: true } } } }),
        db.waEvent.findMany({ where: { linkId: link.id }, orderBy: { at: "desc" }, take: 40, select: { id: true, kind: true, outcome: true, detail: true, model: true, ms: true, at: true, chatId: true } }),
      ])
    : [[], [], []];
  const [needs, drafts] = link
    ? await Promise.all([
        db.waChat.count({ where: { linkId: link.id, handover: { not: null }, NOT: { handover: REPLIED } } }),
        db.waChat.count({ where: { linkId: link.id, draft: { not: null } } }),
      ])
    : [0, 0];
  return {
    server,
    canConfigure: isAdmin,
    link: link
      ? {
          status: link.status,
          qr: link.status === "SCAN" ? link.qr : null,
          problem: link.problem,
          number: link.number,
          connectedAt: link.connectedAt?.toISOString() ?? null,
          settings: {
            aiMode: link.aiMode,
            historyAi: link.historyAi,
            voiceReplies: link.voiceReplies,
            missedCallVoice: link.missedCallVoice,
            liveCalls: link.liveCalls,
            ringSeconds: link.ringSeconds,
            followUps: link.followUps,
            followUpHours: link.followUpHours,
            maxFollowUps: link.maxFollowUps,
            callFollowUps: link.callFollowUps,
          },
        }
      : null,
    assistant: {
      name: assistant?.name ?? "Ora",
      about: assistant?.about ?? "",
      instructions: assistant?.instructions ?? "",
      handoverWords: assistant?.handoverWords ?? "refund, lawyer, manager",
      answerWhen: assistant?.answerWhen ?? "ALWAYS",
      hoursFrom: assistant?.hoursFrom ?? "09:00",
      hoursTo: assistant?.hoursTo ?? "18:00",
      voice: assistant?.voice ?? "Calm female",
      allowLiveCalls: assistant?.allowLiveCalls ?? true,
      maxCallMinutes: assistant?.maxCallMinutes ?? 5,
      teamAnswers: assistant?.teamAnswers ?? true,
    },
    voices: VOICE_NAMES,
    stats: { chats: counts[0]?._count._all ?? 0, unread: counts[0]?._sum.unread ?? 0, needsYou: needs, drafts },
    calls: calls.map((c) => ({ id: c.id, missed: c.missed, byAi: c.byAi, seconds: c.seconds, summary: c.summary, at: c.at.toISOString(), chatId: c.chat.id, who: c.chat.name || c.chat.phone })),
    events: events.map((e) => ({ ...e, at: e.at.toISOString() })),
    team: team.map((t) => ({ id: t.id, status: t.status, number: maskPhone(t.number), connectedAt: t.connectedAt?.toISOString() ?? null, name: t.user.name || t.user.email })),
  };
}
export type WhatsAppState = Awaited<ReturnType<typeof getWhatsApp>>;

/** Asks the worker for a QR code. */
export async function startLink(s: Session) {
  const link = await linkOf(s);
  if (link && link.status !== "OFF") return { status: link.status };
  await db.whatsAppLink.upsert({
    where: { companyId_userId: { companyId: s.companyId, userId: s.userId } },
    // The AI answers by itself unless the person chooses drafts or off.
    create: { companyId: s.companyId, userId: s.userId, status: "WAITING", aiMode: "AUTO" },
    update: { status: "WAITING", qr: null, problem: "" },
  });
  return { status: "WAITING" };
}

/** Ends the link. When the worker is away and nothing was linked yet, it is ended right here. */
export async function stopLink(s: Session, linkId?: string) {
  const link = linkId ? await db.whatsAppLink.findFirst({ where: { id: linkId, companyId: s.companyId } }) : await linkOf(s);
  if (!link) throw new ApiError(404, "No WhatsApp link found");
  if (link.status === "OFF") return { status: "OFF" };
  const { online } = await serverState();
  if (!online && (link.status === "WAITING" || link.status === "SCAN")) {
    await db.$transaction([
      db.whatsAppKey.deleteMany({ where: { linkId: link.id } }),
      db.whatsAppLink.update({ where: { id: link.id }, data: { status: "OFF", qr: null, problem: "" } }),
    ]);
    return { status: "OFF" };
  }
  await db.$transaction([
    db.waMessage.updateMany({ where: { chat: { linkId: link.id }, delivery: { in: ["HELD", "PENDING"] } }, data: { delivery: "FAILED" } }),
    db.whatsAppLink.update({ where: { id: link.id }, data: { status: "STOPPING", qr: null, problem: "" } }),
  ]);
  if (linkId) await db.auditLog.create({ data: { companyId: s.companyId, userId: s.userId, action: "whatsapp.unlink", entity: "WhatsAppLink", entityId: link.id } }).catch(() => undefined);
  return { status: "STOPPING" };
}

const mode = z.enum(["OFF", "DRAFT", "AUTO"]);
export const linkSettingsInput = z.object({
  aiMode: mode.optional(),
  historyAi: z.boolean().optional(),
  voiceReplies: z.boolean().optional(),
  missedCallVoice: z.boolean().optional(),
  liveCalls: z.boolean().optional(),
  ringSeconds: z.number().int().min(5).max(60).optional(),
  followUps: z.boolean().optional(),
  followUpHours: z.number().int().min(1).max(168).optional(),
  maxFollowUps: z.number().int().min(1).max(5).optional(),
  callFollowUps: z.boolean().optional(),
});
export async function updateLinkSettings(s: Session, input: z.infer<typeof linkSettingsInput>) {
  const before = await linkOf(s);
  const link = await db.whatsAppLink.upsert({
    where: { companyId_userId: { companyId: s.companyId, userId: s.userId } },
    create: { companyId: s.companyId, userId: s.userId, aiMode: "AUTO", ...input },
    update: input,
  });
  // "AI in chats from before linking" also changes the chats already brought in: those with messages from
  // before the phone was linked. Chats the person set by hand to drafts or answers are left alone.
  if (input.historyAi !== undefined && before && input.historyAi !== before.historyAi && link.connectedAt) {
    await db.$executeRaw`UPDATE "WaChat" c SET "aiMode" = ${input.historyAi ? null : "OFF"}::"WaAiMode"
      WHERE c."linkId" = ${link.id} AND c."aiMode" ${input.historyAi ? Prisma.sql`= 'OFF'::"WaAiMode"` : Prisma.sql`IS NULL`}
      AND EXISTS (SELECT 1 FROM "WaMessage" m WHERE m."chatId" = c."id" AND m."at" < ${link.connectedAt})`;
  }
  return { ok: true };
}

const clock = z.string().refine(isClock, "Use a time like 09:00");
export const assistantInput = z.object({
  name: z.string().trim().min(1).max(40),
  about: z.string().max(6000),
  instructions: z.string().max(2000),
  handoverWords: z.string().max(500),
  answerWhen: z.enum(["ALWAYS", "AFTER_HOURS"]),
  hoursFrom: clock,
  hoursTo: clock,
  voice: z.enum(VOICE_NAMES as [string, ...string[]]),
  allowLiveCalls: z.boolean(),
  maxCallMinutes: z.number().int().min(1).max(10),
  teamAnswers: z.boolean(),
});
export async function updateAssistant(s: Session, input: z.infer<typeof assistantInput>) {
  if (!hasRole(s, "ADMIN")) throw new ApiError(403, "Only owners and admins can change the WhatsApp assistant");
  await db.whatsAppAssistant.upsert({ where: { companyId: s.companyId }, create: { companyId: s.companyId, ...input }, update: input });
  await db.auditLog.create({ data: { companyId: s.companyId, userId: s.userId, action: "whatsapp.assistant.update", entity: "WhatsAppAssistant", entityId: s.companyId } }).catch(() => undefined);
  return { ok: true };
}

// ---------- Inbox (own chats only) ----------
async function myChat(s: Session, chatId: string) {
  const chat = await db.waChat.findFirst({ where: { id: chatId, companyId: s.companyId, link: { userId: s.userId } }, include: { link: true } });
  if (!chat) throw new ApiError(404, "Chat not found");
  return chat;
}

export const chatFilter = z.enum(["all", "needs", "drafts", "unread"]).catch("all");
export async function listChats(s: Session, filter: z.infer<typeof chatFilter>, q: string) {
  const link = await linkOf(s);
  if (!link) return [];
  const term = q.trim().slice(0, 60);
  const chats = await db.waChat.findMany({
    where: {
      linkId: link.id,
      ...(filter === "needs" ? { handover: { not: null }, NOT: { handover: REPLIED } } : filter === "drafts" ? { draft: { not: null } } : filter === "unread" ? { unread: { gt: 0 } } : {}),
      ...(term ? { OR: [{ name: { contains: term, mode: "insensitive" as const } }, { phone: { contains: term.replace(/[^\d+]/g, "") || term } }] } : {}),
    },
    orderBy: { lastMessageAt: "desc" },
    take: 100,
    select: { id: true, name: true, phone: true, aiMode: true, handover: true, draft: true, unread: true, lastMessageAt: true, number: true, messages: { orderBy: { at: "desc" }, take: 1, select: { body: true, author: true } } },
  });
  return chats.map((c) => ({
    id: c.id,
    name: c.name,
    phone: c.phone,
    aiMode: c.aiMode,
    needsYou: needsYou(c.handover),
    hasDraft: !!c.draft,
    unread: c.unread,
    current: c.number === link.number,
    lastMessageAt: c.lastMessageAt.toISOString(),
    preview: c.messages[0] ? `${c.messages[0].author === "CONTACT" ? "" : c.messages[0].author === "AI" ? "AI: " : c.messages[0].author === "PERSON" ? "You: " : ""}${c.messages[0].body}`.slice(0, 120) : "",
  }));
}
export type WaChatRow = Awaited<ReturnType<typeof listChats>>[number];

export async function getChat(s: Session, chatId: string) {
  const chat = await myChat(s, chatId);
  const messages = await db.waMessage.findMany({ where: { chatId }, orderBy: { at: "desc" }, take: 150, select: { id: true, author: true, body: true, at: true, delivery: true, voiceMime: true } });
  if (chat.unread) await db.waChat.update({ where: { id: chatId }, data: { unread: 0 } });
  return {
    id: chat.id,
    name: chat.name,
    phone: chat.phone,
    aiMode: chat.aiMode,
    linkMode: chat.link.aiMode,
    needsYou: needsYou(chat.handover),
    draft: chat.draft,
    followUps: chat.followUps,
    noFollowUps: chat.noFollowUps,
    canSend: chat.link.status === "CONNECTED" && chat.number === chat.link.number,
    messages: messages.reverse().map((m) => ({ id: m.id, author: m.author, body: m.body, at: m.at.toISOString(), delivery: m.delivery, hasVoice: !!m.voiceMime })),
  };
}
export type WaChatDetail = Awaited<ReturnType<typeof getChat>>;

export const replyInput = z.object({ body: z.string().trim().min(1).max(4000), fromDraft: z.boolean().optional() });
/** A person writes, or sends the AI's draft. The worker delivers it from the linked phone. */
export async function reply(s: Session, chatId: string, input: z.infer<typeof replyInput>) {
  const chat = await myChat(s, chatId);
  if (chat.link.status !== "CONNECTED" || chat.number !== chat.link.number) throw new ApiError(409, "Your phone is not connected, so this chat can't send right now");
  const at = new Date();
  await db.$transaction([
    db.waMessage.create({ data: { chatId, author: input.fromDraft ? "AI" : "PERSON", body: input.body, at, delivery: "PENDING" } }),
    db.waChat.update({ where: { id: chatId }, data: { draft: null, unread: 0, lastMessageAt: at, handover: input.fromDraft ? null : REPLIED } }),
  ]);
  return { ok: true };
}

export const chatUpdateInput = z.object({
  aiMode: mode.nullable().optional(),
  resolve: z.literal(true).optional(),
  discardDraft: z.literal(true).optional(),
  noFollowUps: z.boolean().optional(),
});
export async function updateChat(s: Session, chatId: string, input: z.infer<typeof chatUpdateInput>) {
  await myChat(s, chatId);
  await db.waChat.update({
    where: { id: chatId },
    data: {
      ...(input.aiMode !== undefined ? { aiMode: input.aiMode } : {}),
      ...(input.resolve ? { handover: null } : {}),
      ...(input.discardDraft ? { draft: null } : {}),
      ...(input.noFollowUps !== undefined ? { noFollowUps: input.noFollowUps } : {}),
    },
  });
  return { ok: true };
}

/** The sound of a voice message, for the person whose chat it is. */
export async function voiceOf(s: Session, messageId: string) {
  const m = await db.waMessage.findFirst({ where: { id: messageId, chat: { companyId: s.companyId, link: { userId: s.userId } } }, select: { voice: true, voiceMime: true } });
  if (!m?.voice) throw new ApiError(404, "No voice message");
  return { data: m.voice, mime: m.voiceMime ?? "audio/ogg" };
}

/** For the bell: what waits for this person on WhatsApp. */
export async function whatsappWaiting(s: Session) {
  const link = await linkOf(s);
  if (!link) return { needs: 0, drafts: 0, at: null as Date | null };
  const [needs, drafts] = await Promise.all([
    db.waChat.findMany({ where: { linkId: link.id, handover: { not: null }, NOT: { handover: REPLIED } }, select: { lastMessageAt: true }, orderBy: { lastMessageAt: "desc" }, take: 50 }),
    db.waChat.count({ where: { linkId: link.id, draft: { not: null } } }),
  ]);
  return { needs: needs.length, drafts, at: needs[0]?.lastMessageAt ?? null };
}
