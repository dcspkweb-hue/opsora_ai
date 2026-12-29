/**
 * Opsora WhatsApp worker. Holds the WhatsApp connection of every linked phone, answers with the AI, follows up and
 * takes calls. Start it with `npm run whatsapp` on a machine that is always on (a Railway service, a VPS or an office
 * PC). Only one may run per database: a second one waits and takes over when the first stops.
 * It takes no connections from outside: the web app and this worker meet only in the database.
 *
 * Needs: DATABASE_URL (the same database as the web app people use), WHATSAPP_SECRET (32+ random characters, only
 * here, never on Vercel), GROQ_API_KEY and/or OPENROUTER_API_KEY, ELEVENLABS_API_KEY for hearing voice messages and calls, and EASYVOICE_API_KEY (optional) for the AI's voice messages.
 */
import { existsSync } from "node:fs";
import { randomUUID } from "node:crypto";
import type { Contact, WAMessage, WASocket, SignalDataTypeMap, AuthenticationState, BaileysEventMap, WACallEvent } from "baileys";
import type { OldChat } from "@/modules/integrations/whatsapp/inbox";

for (const file of [".env.local", ".env"]) if (existsSync(file) && typeof process.loadEnvFile === "function") process.loadEnvFile(file);

/** Only ids and states: never a number, a name or a message. */
const say = (event: string, data: object = {}) => console.log(JSON.stringify({ at: new Date().toISOString(), log: "whatsapp", event, ...data }));
const reason = (e: unknown) => (e instanceof Error ? e.name : "error");
const noNumbers = (text: string) => text.slice(0, 200).replace(/\d{5,}/g, "#");
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

async function main() {
  if ((process.env.WHATSAPP_SECRET ?? "").length < 32) throw new Error("Set WHATSAPP_SECRET (at least 32 random characters)");
  if (!process.env.DATABASE_URL) throw new Error("Set DATABASE_URL");
  // Which database, without the password: it must be the one the website people use writes to.
  try {
    const u = new URL(process.env.DATABASE_URL);
    say("database", { host: u.hostname, name: u.pathname.slice(1) });
  } catch {
    say("database", { host: "unreadable DATABASE_URL" });
  }
  say("keys", { whatsappSecret: true, groq: !!process.env.GROQ_API_KEY, openrouter: !!process.env.OPENROUTER_API_KEY, elevenlabs: !!process.env.ELEVENLABS_API_KEY, easyvoice: !!process.env.EASYVOICE_API_KEY });
  const { default: makeWASocket, BufferJSON, DisconnectReason, initAuthCreds, makeCacheableSignalKeyStore, proto, generateMessageIDV2, normalizeMessageContent, downloadMediaMessage, isLidUser, isPnUser, jidDecode } = await import("baileys");
  const { default: pino } = await import("pino");
  const { default: QRCode } = await import("qrcode");
  const { db } = await import("@/server/db");
  const { answerContact, dueFollowUp, runFollowUp, speakMessage, unanswered } = await import("@/modules/integrations/whatsapp/answer");
  const { forgetKeys, readKeys, writeKeys } = await import("@/modules/integrations/whatsapp/keys");
  const { saveAnsweredCall, saveArrived, saveDelivery, saveHistory, saveMissedCall, saveNames } = await import("@/modules/integrations/whatsapp/inbox");
  const { claim, nextMessages, releaseStuck, setDelivery } = await import("@/modules/integrations/whatsapp/outbox");
  const { dropLease, holdLease, linked, setLink, unlinked } = await import("@/modules/integrations/whatsapp/link");
  const { contentOf, opusSeconds } = await import("@/modules/integrations/whatsapp/content");
  const { HISTORY } = await import("@/modules/integrations/whatsapp/rules");
  const { aiReady } = await import("@/modules/integrations/whatsapp/ai");
  const { callVoiceReady, voiceReady } = await import("@/modules/integrations/whatsapp/voice");
  const { callDesk } = await import("@/modules/integrations/whatsapp/calls");
  const { setCallsReady } = await import("@/modules/integrations/whatsapp/agent");

  // Live calls need the optional call library. Without it, missed calls still get a voice message.
  let voip: typeof import("baileys-voip") | null = null;
  try {
    voip = await import("baileys-voip");
  } catch (e) {
    say("no live calls", { problem: reason(e) });
  }
  const desk = voip ? callDesk(voip, say) : null;
  const can = { ai: aiReady(), voice: voiceReady(), calls: !!desk && callVoiceReady() };
  setCallsReady(can.calls);

  /** The library's own warnings, without the details, which hold numbers. */
  const logger = pino({ level: "warn" }, {
    write: (line: string) => {
      const { level, msg = "", err } = JSON.parse(line) as { level: number; msg?: string; err?: { type?: string; message?: string } };
      say("library", { level, msg: noNumbers(msg), ...(err ? { problem: noNumbers(`${err.type}: ${err.message}`) } : {}) });
    },
  });

  type Session = { linkId: string; sock: WASocket | null; open: boolean; ended: boolean; tries: number; since: number; sending: boolean; calls: Map<string, { phone: string; accepted?: number }>; onWhatsApp: Set<string> };
  const sessions = new Map<string, Session>();
  const instance = randomUUID();
  const caughtUp = new Set<string>();

  /** The login, read from and written to the sealed table. */
  async function loadAuth(linkId: string, ended: () => boolean): Promise<AuthenticationState & { save: () => Promise<void> }> {
    const pack = (v: unknown) => JSON.stringify(v, BufferJSON.replacer);
    const unpack = (v: string) => JSON.parse(v, BufferJSON.reviver);
    const saved = (await readKeys(linkId, ["creds"])).get("creds");
    // Leftovers of an older link would only confuse a new one.
    if (!saved) await forgetKeys(linkId);
    const creds = saved ? unpack(saved) : initAuthCreds();
    return {
      creds,
      keys: makeCacheableSignalKeyStore(
        {
          get: async <T extends keyof SignalDataTypeMap>(type: T, ids: string[]) => {
            const rows = await readKeys(linkId, ids.map((id) => `${type}:${id}`));
            const out: { [id: string]: SignalDataTypeMap[T] } = {};
            for (const id of ids) {
              const text = rows.get(`${type}:${id}`);
              if (text !== undefined) {
                const value = unpack(text);
                out[id] = type === "app-state-sync-key" ? (proto.Message.AppStateSyncKeyData.fromObject(value) as unknown as SignalDataTypeMap[T]) : value;
              }
            }
            return out;
          },
          set: async (data) =>
            ended() ? undefined : writeKeys(linkId, Object.fromEntries(Object.entries(data).flatMap(([type, rows]) => Object.entries(rows ?? {}).map(([id, v]) => [`${type}:${id}`, v ? pack(v) : null])))),
        },
        logger,
      ),
      save: () => writeKeys(linkId, { creds: pack(creds) }),
    };
  }

  /** WhatsApp often hides the number behind an id of its own ("lid"). */
  async function phoneOf(s: Session, ...jids: (string | null | undefined)[]) {
    const number =
      jids.find((j) => j && isPnUser(j)) ??
      (await (async () => {
        const lid = jids.find((j) => j && isLidUser(j));
        return lid ? s.sock?.signalRepository.lidMapping.getPNForLID(lid) : null;
      })());
    const user = number ? jidDecode(number)?.user : undefined;
    return user ? `+${user}` : null;
  }

  // ---------- From the phone ----------
  /** People often write three short messages. The AI answers once, after the last one. */
  const answers = new Map<string, ReturnType<typeof setTimeout>>();
  function answerSoon(chatId: string, messageId: string) {
    clearTimeout(answers.get(chatId));
    answers.set(chatId, setTimeout(() => {
      answers.delete(chatId);
      answerContact(chatId, messageId).catch((e) => say("answer failed", { problem: reason(e) }));
    }, 3000));
  }
  async function arrived(s: Session, m: WAMessage) {
    const { key } = m;
    const at = new Date(Number(m.messageTimestamp ?? 0) * 1000);
    if (!key.id || !m.message || at.getTime() < s.since - 60_000) return;
    const phone = await phoneOf(s, key.remoteJid, key.remoteJidAlt);
    if (!phone) return;
    const found = contentOf(normalizeMessageContent(m.message));
    if (!found) return;
    let { body } = found;
    let sound: { mime: string; data: Uint8Array<ArrayBuffer> } | undefined;
    if (found.voice) {
      if (found.voice.seconds > 300) body = "Voice message (longer than 5 minutes, listen to it on the phone)";
      else
        try {
          sound = { mime: found.voice.mime, data: new Uint8Array(await downloadMediaMessage(m, "buffer", {}, { logger, reuploadRequest: s.sock!.updateMediaMessage })) };
        } catch {
          body = "Voice message (could not be loaded, listen to it on the phone)";
        }
    }
    const saved = await saveArrived(s.linkId, { phone, name: m.pushName ?? "", waId: key.id, fromMe: !!key.fromMe, body, sound, at });
    if (!saved) return;
    say(key.fromMe ? "sent from the phone" : "message", { link: s.linkId, voice: !!sound });
    // After a long break, old questions are for a person.
    if (saved.answer && Date.now() - at.getTime() < 2 * 3_600_000) answerSoon(saved.chatId, saved.messageId);
  }
  /** `own`: from the phone's contact list, not the name people gave themselves. */
  async function named(s: Session, contacts: Partial<Contact>[], own: boolean) {
    const found = [];
    for (const c of contacts) {
      const name = own ? c.name : c.name || c.notify;
      const phone = name ? await phoneOf(s, c.phoneNumber, c.id, c.lid) : null;
      if (name && phone) found.push({ phone, name, own });
    }
    const saved = s.ended ? 0 : await saveNames(s.linkId, found);
    if (saved) say("names", { link: s.linkId, saved });
  }
  /** The chats from before the phone was linked. WhatsApp sends them in parts, right after linking. */
  async function oldChats(s: Session, { chats, contacts, messages, lidPnMappings }: BaileysEventMap["messaging-history.set"]) {
    const number = new Map((lidPnMappings ?? []).map((x) => [x.lid, x.pn]));
    const names = new Map<string, string>();
    const byChat = new Map<string, WAMessage[]>();
    for (const c of contacts) for (const jid of [c.id, c.lid, c.phoneNumber]) if (jid && (c.name || c.notify)) names.set(jid, (c.name || c.notify)!);
    for (const c of chats) if (c.id && c.name && !names.has(c.id)) names.set(c.id, c.name);
    const oldest = Date.now() / 1000 - HISTORY.days * 86_400;
    for (const m of messages) {
      const jid = m.key.remoteJid;
      if (jid && (isPnUser(jid) || isLidUser(jid)) && m.key.id && m.message && Number(m.messageTimestamp) > oldest) byChat.set(jid, [...(byChat.get(jid) ?? []), m]);
    }
    const time = (l: WAMessage[]) => Math.max(...l.map((m) => Number(m.messageTimestamp)));
    const old: OldChat[] = [];
    for (const [jid, list] of [...byChat].sort((a, b) => time(b[1]) - time(a[1])).slice(0, HISTORY.chats)) {
      const phone = await phoneOf(s, jid, number.get(jid), list[0].key.remoteJidAlt);
      if (!phone) continue;
      const rows = list.flatMap((m) => {
        const found = contentOf(normalizeMessageContent(m.message));
        return found ? [{ waId: m.key.id!, fromMe: !!m.key.fromMe, body: found.voice ? "Voice message (from before, listen to it on the phone)" : found.body, at: new Date(Number(m.messageTimestamp) * 1000) }] : [];
      });
      const name = names.get(jid) ?? names.get(`${phone.slice(1)}@s.whatsapp.net`) ?? list.find((m) => !m.key.fromMe && m.pushName)?.pushName ?? "";
      old.push({ phone, name, messages: rows });
    }
    if (!s.ended) say("old chats", { link: s.linkId, received: messages.length, found: byChat.size, saved: await saveHistory(s.linkId, old) });
    await named(s, contacts, false);
  }
  async function called(s: Session, c: WACallEvent) {
    // The AI's own calls are not someone calling in.
    if (c.isGroup || desk?.placedByAi(c.id)) return;
    const phone = await phoneOf(s, c.callerPn, c.from, c.chatId);
    const known = s.calls.get(c.id);
    if (c.status === "offer") {
      if (phone) s.calls.set(c.id, { phone });
      return;
    }
    if (c.status === "accept") {
      if (known) known.accepted = Date.now();
      return;
    }
    if (c.status !== "timeout" && c.status !== "reject" && c.status !== "terminate") return;
    if (!known) return;
    s.calls.delete(c.id);
    if (known.accepted) return saveAnsweredCall(s.linkId, known.phone, Math.round((Date.now() - known.accepted) / 1000), new Date(known.accepted));
    say("missed call", { link: s.linkId });
    const held = await saveMissedCall(s.linkId, known.phone, Date.now() - c.date.getTime() < 30 * 60_000);
    if (held) await speakMessage(held);
  }

  /** Live calls of the AI. Without them, a missed call still gets a voice message. */
  function setUpCalls(s: Session) {
    if (!desk || !voip) return;
    try {
      desk.attach(
        { linkId: s.linkId, manager: voip.createCallManager(s.sock!), phoneOf: (...jids) => phoneOf(s, ...jids), taken: (id) => void s.calls.delete(id) },
        (id) => void speakMessage(id).catch((e) => say("voice failed", { problem: reason(e) })),
      );
    } catch (e) {
      say("no live calls", { link: s.linkId, problem: reason(e) });
    }
  }

  // ---------- To the phone ----------
  async function send(s: Session, m: Awaited<ReturnType<typeof nextMessages>>[number]) {
    const { sock } = s;
    const phone = m.chat.phone.slice(1);
    const jid = `${phone}@s.whatsapp.net`;
    if (!sock || !s.open) return;
    const waId = m.waId ?? generateMessageIDV2(sock.user?.id);
    if (!(await claim(m.id, waId))) return;
    try {
      if (!s.onWhatsApp.has(phone)) {
        const [check] = (await sock.onWhatsApp(jid)) ?? [];
        if (!check?.exists) {
          await setDelivery(m.id, "FAILED");
          return say("not on WhatsApp", { link: s.linkId });
        }
        s.onWhatsApp.add(phone);
      }
      // Like a person: first "typing", then the message.
      await sock.sendPresenceUpdate(m.voice ? "recording" : "composing", jid).catch(() => {});
      await pause(700 + Math.min(2000, m.body.length * 10) + Math.random() * 500);
      // Ogg Opus plays as a voice note; other sound (EasyVoice MP3) goes as an audio message.
      const note = !m.voiceMime || m.voiceMime.includes("ogg");
      await sock.sendMessage(jid, m.voice ? (note ? { audio: Buffer.from(m.voice), mimetype: m.voiceMime ?? "audio/ogg; codecs=opus", ptt: true, seconds: opusSeconds(m.voice) } : { audio: Buffer.from(m.voice), mimetype: m.voiceMime!, ptt: false }) : { text: m.body }, { messageId: waId });
      await setDelivery(m.id, "SENT");
      say("sent", { link: s.linkId, voice: !!m.voice });
    } catch (e) {
      // Without a connection it waits; the same id is used again, so it cannot arrive twice.
      await setDelivery(m.id, s.open ? "FAILED" : "PENDING");
      say("not sent", { link: s.linkId, problem: reason(e) });
    }
  }
  async function sendWaiting() {
    const ready = [...sessions.values()].filter((s) => s.open && !s.sending);
    const waiting = await nextMessages(ready.map((s) => s.linkId));
    for (const s of ready) {
      const mine = waiting.filter((m) => m.chat.linkId === s.linkId);
      if (!mine.length) continue;
      s.sending = true;
      void (async () => {
        for (const m of mine) await send(s, m);
      })()
        .catch((e) => say("sending failed", { problem: reason(e) }))
        .finally(() => {
          s.sending = false;
        });
    }
  }

  // ---------- Answers that failed (no AI key yet, model busy) ----------
  let lastRetry = 0;
  function retryFailed() {
    if (!can.ai || Date.now() - lastRetry < 60_000) return;
    lastRetry = Date.now();
    void (async () => {
      for (const s of [...sessions.values()].filter((x) => x.open))
        for (const m of await unanswered(s.linkId, new Date(s.since), true))
          if (!answers.has(m.chatId)) {
            say("trying again", { link: s.linkId });
            answerSoon(m.chatId, m.messageId);
          }
    })().catch((e) => say("retry failed", { problem: reason(e) }));
  }

  // ---------- AI calls: asked for by a contact, or follow-ups ----------
  let lastRing = 0;
  function ringDue() {
    if (!desk || !can.calls || Date.now() - lastRing < 10_000) return;
    lastRing = Date.now();
    void (async () => {
      // A call that waited too long is no use any more.
      await db.waCall.updateMany({ where: { state: "QUEUED", dueAt: { lt: new Date(Date.now() - 2 * 3_600_000) } }, data: { state: "DONE", missed: true, summary: "Not called: it waited too long" } });
      const open = [...sessions.values()].filter((x) => x.open).map((x) => x.linkId);
      if (!open.length) return;
      const due = await db.waCall.findMany({ where: { state: "QUEUED", outgoing: true, linkId: { in: open }, dueAt: { lte: new Date() } }, orderBy: { dueAt: "asc" }, take: 4, select: { id: true, linkId: true } });
      for (const c of due) void desk.ring(c.linkId, c.id).catch((e) => say("AI call failed", { problem: reason(e) }));
    })().catch((e) => say("calls failed", { problem: reason(e) }));
  }

  // ---------- Follow-ups ----------
  let following = false;
  let lastFollow = 0;
  /** One follow-up per phone per round, one round every 30 seconds at most. */
  function followInBackground() {
    if (following || Date.now() - lastFollow < 30_000 || !can.ai) return;
    following = true;
    void (async () => {
      for (const s of [...sessions.values()].filter((x) => x.open)) {
        if (closing) return;
        const due = await dueFollowUp(s.linkId);
        if (due) {
          await runFollowUp(due);
          say("follow-up", { link: s.linkId });
        }
      }
    })()
      .catch((e) => say("follow-ups failed", { problem: reason(e) }))
      .finally(() => {
        following = false;
        lastFollow = Date.now();
      });
  }

  // ---------- One phone ----------
  async function start(linkId: string, tries = 0) {
    const link = await db.whatsAppLink.findUnique({ where: { id: linkId } });
    if (!link || link.status === "OFF" || link.status === "STOPPING") return;
    const s: Session = { linkId, sock: null, open: false, ended: false, tries, since: link.connectedAt?.getTime() ?? Date.now(), sending: false, calls: new Map(), onWhatsApp: new Set() };
    sessions.set(linkId, s);
    let auth: Awaited<ReturnType<typeof loadAuth>>;
    try {
      auth = await loadAuth(linkId, () => s.ended);
    } catch (e) {
      say("login unreadable", { link: linkId, problem: reason(e) });
      sessions.delete(linkId);
      return void (await unlinked(linkId, "The saved login could not be read. Please scan the QR code again."));
    }
    if (s.ended) return;
    const personal = (jid: string) => !!(isPnUser(jid) || isLidUser(jid));
    const sock = makeWASocket({
      auth,
      logger,
      markOnlineOnConnect: false,
      syncFullHistory: false,
      // Not the whole history. Without any of it, WhatsApp links are unstable.
      shouldSyncHistoryMessage: ({ syncType }) => syncType !== proto.HistorySync.HistorySyncType.FULL,
      // Groups, status and channels are none of Opsora's business.
      shouldIgnoreJid: (jid) => !personal(jid),
      getMessage: async (key) => {
        const m = key.id ? await db.waMessage.findFirst({ where: { waId: key.id, chat: { linkId } }, select: { body: true } }) : null;
        return m ? { conversation: m.body } : undefined;
      },
    });
    s.sock = sock;
    /** One after another: the second message must not be saved before the first. */
    let queue = Promise.resolve();
    const inOrder = (work: () => Promise<unknown>) => {
      queue = queue.then(async () => { if (!s.ended) await work(); }).catch((e) => say("not saved", { link: linkId, problem: reason(e) }));
    };
    let saving = Promise.resolve();
    sock.ev.on("creds.update", () => {
      saving = saving.then(() => (s.ended ? undefined : auth.save())).catch((e) => say("login not saved", { link: linkId, problem: reason(e) }));
    });
    /** Apart from the queue, so new messages do not wait for hundreds of old ones. */
    let past = Promise.resolve();
    sock.ev.on("messaging-history.set", (h) => {
      past = past.then(() => oldChats(s, h)).catch((e) => say("old chats not saved", { link: linkId, problem: reason(e) }));
    });
    sock.ev.on("contacts.upsert", (c) => {
      past = past.then(() => named(s, c, true)).catch((e) => say("names not saved", { link: linkId, problem: reason(e) }));
    });
    sock.ev.on("messages.upsert", ({ messages }) => {
      for (const m of messages) if (m.key.remoteJid && personal(m.key.remoteJid)) inOrder(() => arrived(s, m));
    });
    sock.ev.on("messages.update", (updates) => {
      for (const { key, update } of updates)
        if (key.fromMe && key.id && update.status != null) {
          const news = ({ 0: "FAILED", 2: "SENT", 3: "DELIVERED", 4: "READ", 5: "READ" } as const)[update.status as 0 | 2 | 3 | 4 | 5];
          const id = key.id;
          if (news) inOrder(() => saveDelivery(linkId, id, news));
        }
    });
    sock.ev.on("call", (calls) => {
      for (const c of calls) inOrder(() => called(s, c));
    });
    sock.ev.on("connection.update", async ({ connection, qr, lastDisconnect }) => {
      if (s.ended) return;
      try {
        if (qr) await setLink(linkId, "SCAN", { qr: await QRCode.toDataURL(qr, { margin: 1, width: 320 }) });
        if (connection === "open") {
          const problem = await linked(linkId, jidDecode(sock.user?.id)?.user ?? "");
          if (problem) {
            say("refused", { link: linkId });
            return void (await stop(s, true, problem));
          }
          await releaseStuck(linkId);
          s.open = true;
          s.tries = 0;
          say("linked", { link: linkId });
          setUpCalls(s);
          // Once: what was left without an answer while the worker was away.
          if (!caughtUp.has(linkId)) {
            caughtUp.add(linkId);
            for (const m of await unanswered(linkId, new Date(s.since))) if (!answers.has(m.chatId)) answerSoon(m.chatId, m.messageId);
          }
        }
        if (connection === "close") {
          s.open = false;
          s.ended = true;
          sessions.delete(linkId);
          await desk?.detach(linkId);
          await saving;
          const code = (lastDisconnect?.error as { output?: { statusCode?: number } } | undefined)?.output?.statusCode;
          say("closed", { link: linkId, code });
          if (code === DisconnectReason.loggedOut) return void (await unlinked(linkId, "The phone ended the link. Scan the QR code to link it again."));
          if (code === DisconnectReason.forbidden) return void (await unlinked(linkId, "WhatsApp refused this number. Check WhatsApp on the phone."));
          if (!auth.creds.me) {
            await forgetKeys(linkId);
            return void (await setLink(linkId, "OFF", { problem: "The QR code was not scanned in time. Please try again." }));
          }
          // Right after scanning, WhatsApp always asks for one new start.
          if (code !== DisconnectReason.restartRequired) await setLink(linkId, "RECONNECTING");
          const wait = code === DisconnectReason.restartRequired ? 0 : Math.min(5 * 60_000, 2000 * 2 ** s.tries);
          setTimeout(() => { if (!closing && !sessions.has(linkId)) startSafely(linkId, s.tries + 1); }, wait);
        }
      } catch (e) {
        say("link failed", { link: linkId, problem: reason(e) });
      }
    });
  }
  const startSafely = (linkId: string, tries = 0) => {
    start(linkId, tries).catch((e) => {
      sessions.delete(linkId);
      say("start failed", { link: linkId, problem: reason(e) });
    });
  };
  /** Ends the link. With `forget`, the phone also removes this device and the login is deleted. */
  async function stop(s: Session, forget: boolean, problem = "") {
    s.ended = true;
    s.open = false;
    sessions.delete(s.linkId);
    await desk?.detach(s.linkId);
    if (forget) {
      await Promise.race([s.sock?.logout().catch(() => {}), pause(8000)]);
      await unlinked(s.linkId, problem);
    } else s.sock?.end(undefined);
  }

  // ---------- The loop ----------
  let closing = false;
  const close = async () => {
    if (closing) return;
    closing = true;
    say("stopping");
    await Promise.race([Promise.all([...sessions.values()].map((s) => stop(s, false).catch(() => {}))), desk?.stop(), pause(5000)]);
    await dropLease(instance).catch(() => {});
    process.exit(0);
  };
  process.on("SIGINT", close);
  process.on("SIGTERM", close);
  process.on("unhandledRejection", (e) => say("unexpected", { problem: reason(e) }));

  for (let told = false; !(await holdLease(instance, can)); told = true) {
    if (!told) say("waiting: another WhatsApp worker is running, this one takes over when it stops");
    if (closing) return;
    await pause(5000);
  }
  say("ready", can);
  await desk?.clean();
  for (const l of await db.whatsAppLink.findMany({ where: { status: { in: ["CONNECTED", "RECONNECTING", "SCAN"] } }, select: { id: true } })) startSafely(l.id);
  let lease = Date.now();
  while (!closing) {
    try {
      if (Date.now() - lease > 10_000) {
        if (!(await holdLease(instance, can))) {
          say("another worker took over");
          break;
        }
        lease = Date.now();
      }
      for (const l of await db.whatsAppLink.findMany({ where: { status: { in: ["WAITING", "STOPPING"] } }, select: { id: true, status: true } })) {
        const s = sessions.get(l.id);
        if (l.status === "STOPPING") {
          if (s) await stop(s, true);
          else if ((await readKeys(l.id, ["creds"]).catch(() => new Map())).size) await unlinked(l.id, "Also remove Opsora on the phone, under WhatsApp → Linked devices.");
          else await unlinked(l.id);
        } else if (!s) {
          await setLink(l.id, "SCAN");
          startSafely(l.id);
        }
      }
      await sendWaiting();
      retryFailed();
      followInBackground();
      ringDue();
    } catch (e) {
      say("loop", { problem: reason(e) });
      await pause(5000);
    }
    await pause(2000);
  }
  await close();
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
