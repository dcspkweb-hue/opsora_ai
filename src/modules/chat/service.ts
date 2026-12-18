import "server-only";
import { z } from "zod";
import { safeText } from "@/lib/sanitize";
import { db } from "@/server/db";
import { ApiError } from "@/server/http";
import type { Session } from "@/server/auth/session";
import { assertCompanyUsers, companyPeople, namesFor } from "@/modules/work/people";
import { directKey } from "@/modules/work/progress";

/**
 * Organisation chat: one-to-one and group conversations.
 *
 * Privacy rules:
 * - A conversation can only be read or written by its members. Every query checks the
 *   company *and* membership, so ids guessed or copied from elsewhere get a 404.
 * - Only active people in the same company can be added.
 * - The company OWNER (and only the owner) can review all conversations, read-only, from
 *   the Logs view. Each time they open a conversation that way it goes into the audit log.
 * - Ora has no chat tools, so chats never reach the AI.
 */

const MESSAGE_MAX = 2000;

async function roomFor(s: Session, roomId: string) {
  const room = await db.chatRoom.findFirst({
    where: { id: roomId, companyId: s.companyId, members: { some: { userId: s.userId } } },
    select: { id: true, kind: true, name: true, createdById: true, members: { select: { userId: true } } },
  });
  if (!room) throw new ApiError(404, "Conversation not found");
  return room;
}

function title(room: { kind: string; name: string | null; members: { userId: string }[] }, me: string, names: Map<string, string>) {
  if (room.kind === "GROUP") return room.name || "Group";
  const other = room.members.find((m) => m.userId !== me);
  return other ? (names.get(other.userId) ?? "Former member") : "Just you";
}

/** The user's conversations, newest first, with unread counts. */
export async function listRooms(s: Session) {
  const rooms = await db.chatRoom.findMany({
    where: { companyId: s.companyId, members: { some: { userId: s.userId } } },
    orderBy: { lastMessageAt: "desc" },
    take: 100,
    select: {
      id: true,
      kind: true,
      name: true,
      lastMessageAt: true,
      members: { select: { userId: true, lastReadAt: true } },
      messages: { orderBy: { createdAt: "desc" }, take: 1, select: { body: true, senderId: true, createdAt: true } },
    },
  });
  const names = await namesFor(s.companyId, rooms.flatMap((r) => r.members.map((m) => m.userId)));
  const unread = await Promise.all(
    rooms.map((r) => {
      const mine = r.members.find((m) => m.userId === s.userId);
      return db.chatMessage.count({
        where: { roomId: r.id, companyId: s.companyId, senderId: { not: s.userId }, ...(mine?.lastReadAt && { createdAt: { gt: mine.lastReadAt } }) },
      });
    }),
  );
  return rooms.map((r, i) => {
    const last = r.messages[0];
    const other = r.kind === "DIRECT" ? r.members.find((m) => m.userId !== s.userId)?.userId ?? null : null;
    return {
      id: r.id,
      kind: r.kind,
      title: title(r, s.userId, names),
      otherUserId: other,
      memberCount: r.members.length,
      lastMessage: last ? { body: last.body.slice(0, 120), mine: last.senderId === s.userId, at: last.createdAt.toISOString() } : null,
      lastMessageAt: r.lastMessageAt.toISOString(),
      unread: unread[i],
    };
  });
}

export async function unreadTotal(s: Session) {
  const memberships = await db.chatMember.findMany({
    where: { userId: s.userId, room: { companyId: s.companyId } },
    select: { roomId: true, lastReadAt: true },
    take: 200,
  });
  if (!memberships.length) return { count: 0, latest: null as Date | null };
  const rows = await Promise.all(
    memberships.map((m) =>
      db.chatMessage.findFirst({
        where: { roomId: m.roomId, companyId: s.companyId, senderId: { not: s.userId }, ...(m.lastReadAt && { createdAt: { gt: m.lastReadAt } }) },
        orderBy: { createdAt: "desc" },
        select: { createdAt: true },
      }),
    ),
  );
  const hits = rows.filter((r): r is { createdAt: Date } => !!r);
  return { count: hits.length, latest: hits.length ? new Date(Math.max(...hits.map((h) => h.createdAt.getTime()))) : null };
}

export const openRoomInput = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("DIRECT"), userId: z.string().min(1) }),
  z.object({ kind: z.literal("GROUP"), name: safeText(2, 60), memberIds: z.array(z.string().min(1)).min(1).max(100) }),
]);

/** Open (or reuse) a direct chat, or start a group. */
export async function openRoom(s: Session, input: z.infer<typeof openRoomInput>) {
  if (input.kind === "DIRECT") {
    if (input.userId === s.userId) throw new ApiError(400, "Pick someone else to chat with");
    await assertCompanyUsers(s.companyId, [input.userId]);
    const key = directKey(s.companyId, s.userId, input.userId);
    const existing = await db.chatRoom.findUnique({ where: { directKey: key }, select: { id: true, companyId: true } });
    if (existing && existing.companyId === s.companyId) {
      // Someone may have been removed and re-added; make sure both are members again.
      await db.chatMember.createMany({ data: [s.userId, input.userId].map((userId) => ({ roomId: existing.id, userId })), skipDuplicates: true });
      return { id: existing.id };
    }
    try {
      return await db.chatRoom.create({
        data: { companyId: s.companyId, kind: "DIRECT", directKey: key, createdById: s.userId, members: { create: [{ userId: s.userId }, { userId: input.userId }] } },
        select: { id: true },
      });
    } catch {
      // Both people opened the chat at the same moment: use the one that won.
      const again = await db.chatRoom.findUnique({ where: { directKey: key }, select: { id: true } });
      if (again) return again;
      throw new ApiError(409, "Couldn't open that chat, please try again");
    }
  }
  const memberIds = await assertCompanyUsers(s.companyId, [s.userId, ...input.memberIds]);
  if (memberIds.length < 2) throw new ApiError(400, "Add at least one other person to the group");
  const room = await db.chatRoom.create({
    data: { companyId: s.companyId, kind: "GROUP", name: input.name, createdById: s.userId, members: { create: memberIds.map((userId) => ({ userId })) } },
    select: { id: true },
  });
  await db.auditLog.create({ data: { companyId: s.companyId, userId: s.userId, action: "chat.group.create", entity: "ChatRoom", entityId: room.id, after: { name: input.name, members: memberIds.length } } });
  return room;
}

/** Messages in a room the user belongs to. `after` returns only newer ones (for polling). Marks the room read. */
export async function roomMessages(s: Session, roomId: string, after?: string | null) {
  const room = await roomFor(s, roomId);
  const since = after ? new Date(after) : null;
  const rows = await db.chatMessage.findMany({
    where: { roomId: room.id, companyId: s.companyId, ...(since && !Number.isNaN(since.getTime()) && { createdAt: { gt: since } }) },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: { id: true, body: true, senderId: true, createdAt: true },
  });
  await db.chatMember.update({ where: { roomId_userId: { roomId: room.id, userId: s.userId } }, data: { lastReadAt: new Date() } });
  const people = await companyPeople(s.companyId);
  const byId = new Map(people.map((p) => [p.userId, p]));
  const names = await namesFor(s.companyId, rows.map((r) => r.senderId).filter((id) => id && !byId.has(id)));
  return {
    room: {
      id: room.id,
      kind: room.kind,
      title: title(room, s.userId, new Map([...people.map((p) => [p.userId, p.name] as const), ...names])),
      canManage: room.kind === "GROUP" && room.createdById === s.userId,
      members: room.members.map((m) => byId.get(m.userId) ?? { userId: m.userId, name: names.get(m.userId) ?? "Former member", role: "EMPLOYEE" as const, jobTitle: null, avatarUrl: null }),
    },
    messages: rows.reverse().map((m) => ({
      id: m.id,
      body: m.body,
      mine: m.senderId === s.userId,
      sender: m.senderId ? (byId.get(m.senderId)?.name ?? names.get(m.senderId) ?? "Former member") : "Former member",
      avatarUrl: m.senderId ? (byId.get(m.senderId)?.avatarUrl ?? null) : null,
      at: m.createdAt.toISOString(),
    })),
  };
}

export const sendInput = z.object({ body: safeText(1, MESSAGE_MAX) });

export async function sendMessage(s: Session, roomId: string, input: z.infer<typeof sendInput>) {
  const room = await roomFor(s, roomId);
  // A direct chat with someone who has left the company is read-only.
  if (room.kind === "DIRECT") {
    const other = room.members.find((m) => m.userId !== s.userId);
    if (other) await assertCompanyUsers(s.companyId, [other.userId]).catch(() => {
      throw new ApiError(400, "This person is no longer in your company");
    });
  }
  const now = new Date();
  const msg = await db.chatMessage.create({
    data: { companyId: s.companyId, roomId: room.id, senderId: s.userId, body: input.body },
    select: { id: true, createdAt: true },
  });
  await db.$transaction([
    db.chatRoom.update({ where: { id: room.id }, data: { lastMessageAt: now } }),
    db.chatMember.update({ where: { roomId_userId: { roomId: room.id, userId: s.userId } }, data: { lastReadAt: now } }),
  ]);
  return { id: msg.id, at: msg.createdAt.toISOString() };
}

export const updateGroupInput = z.object({
  name: safeText(2, 60).optional(),
  memberIds: z.array(z.string().min(1)).max(100).optional(),
  leave: z.boolean().optional(),
});

export async function updateGroup(s: Session, roomId: string, input: z.infer<typeof updateGroupInput>) {
  const room = await roomFor(s, roomId);
  if (room.kind !== "GROUP") throw new ApiError(400, "Only groups can be changed");
  if (input.leave) {
    await db.chatMember.delete({ where: { roomId_userId: { roomId: room.id, userId: s.userId } } });
    return { ok: true, left: true };
  }
  if (room.createdById !== s.userId) throw new ApiError(403, "Only the person who made the group can change it");
  await db.$transaction(async (tx) => {
    if (input.name) await tx.chatRoom.update({ where: { id: room.id }, data: { name: input.name } });
    if (input.memberIds) {
      const ids = await assertCompanyUsers(s.companyId, [s.userId, ...input.memberIds]);
      await tx.chatMember.deleteMany({ where: { roomId: room.id, userId: { notIn: ids } } });
      await tx.chatMember.createMany({ data: ids.map((userId) => ({ roomId: room.id, userId })), skipDuplicates: true });
    }
  });
  await db.auditLog.create({ data: { companyId: s.companyId, userId: s.userId, action: "chat.group.update", entity: "ChatRoom", entityId: room.id, after: { name: input.name ?? room.name, members: input.memberIds?.length ?? room.members.length } } });
  return { ok: true };
}

/* ---------------- owner-only conversation logs ---------------- */

function assertOwner(s: Session) {
  if (s.role !== "OWNER") throw new ApiError(403, "Only the company owner can see conversation logs");
}

/** Every conversation in the company, for the owner. Lists who is in it, not what was said. */
export async function listAllRooms(s: Session) {
  assertOwner(s);
  const rooms = await db.chatRoom.findMany({
    where: { companyId: s.companyId },
    orderBy: { lastMessageAt: "desc" },
    take: 300,
    select: { id: true, kind: true, name: true, lastMessageAt: true, members: { select: { userId: true } }, _count: { select: { messages: true } } },
  });
  const names = await namesFor(s.companyId, rooms.flatMap((r) => r.members.map((m) => m.userId)));
  return rooms.map((r) => ({
    id: r.id,
    kind: r.kind,
    title: r.kind === "GROUP" ? r.name || "Group" : r.members.map((m) => names.get(m.userId) ?? "Former member").join(" ↔ "),
    members: r.members.map((m) => names.get(m.userId) ?? "Former member"),
    messages: r._count.messages,
    lastMessageAt: r.lastMessageAt.toISOString(),
  }));
}

/** Read one conversation as the owner. Read-only, and recorded in the audit log. */
export async function readRoomAsOwner(s: Session, roomId: string) {
  assertOwner(s);
  const room = await db.chatRoom.findFirst({
    where: { id: roomId, companyId: s.companyId },
    select: { id: true, kind: true, name: true, members: { select: { userId: true } } },
  });
  if (!room) throw new ApiError(404, "Conversation not found");
  const rows = await db.chatMessage.findMany({
    where: { roomId: room.id, companyId: s.companyId },
    orderBy: { createdAt: "desc" },
    take: 500,
    select: { id: true, body: true, senderId: true, createdAt: true },
  });
  const names = await namesFor(s.companyId, [...room.members.map((m) => m.userId), ...rows.map((r) => r.senderId)]);
  await db.auditLog.create({ data: { companyId: s.companyId, userId: s.userId, action: "chat.logs.view", entity: "ChatRoom", entityId: room.id, after: { messages: rows.length } } });
  return {
    room: { id: room.id, kind: room.kind, title: room.kind === "GROUP" ? room.name || "Group" : room.members.map((m) => names.get(m.userId) ?? "Former member").join(" ↔ ") },
    messages: rows.reverse().map((m) => ({ id: m.id, body: m.body, sender: m.senderId ? (names.get(m.senderId) ?? "Former member") : "Former member", at: m.createdAt.toISOString() })),
  };
}
