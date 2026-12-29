/** Live calls on linked phones: the AI picks up when the person does not, and calls contacts itself. Worker only. */
import { PassThrough } from "node:stream";
import type { Call as VoipCall, CallManager, IncomingCall } from "baileys-voip";
import { db } from "@/server/db";
import { alone, assistantOf, everything, logEvent } from "./answer";
import { callChat, saveMissedCall } from "./inbox";
import { prepareCall, talk, type Line, type Ready } from "./live-call";
import { callVoiceReady as voiceReady } from "./voice";
import { agentId } from "./voice-agent";

type Voip = typeof import("baileys-voip");
type Say = (event: string, data?: object) => void;
/** Each call needs its own voice conversation, and the free plan allows few at once. */
const AT_ONCE = 2;
const why = (e: unknown) => (e instanceof Error ? e.message.replace(/\d{5,}/g, "#").slice(0, 200) : "error");
const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/** Waits until the other side is on the line. Fails when the call ends or nobody comes. */
function connected(voip: Pick<Voip, "CallStatus">, call: VoipCall, ms: number) {
  return new Promise<void>((done, fail) => {
    const { Active, Ended } = voip.CallStatus;
    const late = setTimeout(() => fail(new Error("Nobody answered")), ms);
    const look = () => {
      if (call.status === Active) {
        clearTimeout(late);
        done();
      } else if (call.status === Ended) {
        clearTimeout(late);
        fail(new Error("The call ended"));
      }
    };
    call.on("stateChange", look);
    look();
  });
}
/** A WhatsApp call as a simple line. */
export function lineOf(voip: Pick<Voip, "createAudioPlayer" | "createAudioResource" | "StreamType" | "CallStatus">, call: VoipCall): Line {
  const FRAME = 1920;
  const player = voip.createAudioPlayer();
  let out = new PassThrough({ highWaterMark: 1 << 24 });
  let size = 0;
  let until = 0;
  let pad: ReturnType<typeof setTimeout> | undefined;
  const start = () => {
    out = new PassThrough({ highWaterMark: 1 << 24 });
    size = 0;
    player.play(voip.createAudioResource(out, { inputType: voip.StreamType.Raw }));
  };
  player.on("error", () => {});
  start();
  call.subscribe(player);
  return {
    onSound: (hear) => void call.receiver.subscribe().on("data", hear),
    play(pcm) {
      out.write(pcm);
      size += pcm.length;
      until = Math.max(until, Date.now()) + pcm.length / 32;
      clearTimeout(pad);
      // Only whole frames are played, so the end of a sentence is filled up with silence.
      pad = setTimeout(() => {
        const rest = size % FRAME;
        if (rest) {
          out.write(Buffer.alloc(FRAME - rest));
          size += FRAME - rest;
        }
      }, 250);
    },
    clear() {
      clearTimeout(pad);
      until = 0;
      start();
    },
    idle: () => Date.now() > until + 400,
    hangUp: async () => {
      clearTimeout(pad);
      player.stop();
      await call.hangup();
    },
    ended: new Promise((done) => {
      if (call.status === voip.CallStatus.Ended) done();
      else call.once("ended", () => done());
    }),
  };
}

export type Phone = { linkId: string; manager: CallManager; phoneOf: (...jids: (string | undefined)[]) => Promise<string | null>; /** The AI took this call, so it is not a missed one. */ taken: (id: string) => void };

export function callDesk(voip: Voip, say: Say) {
  const phones = new Map<string, Phone>();
  const busy = new Set<string>();
  const live = new Map<string, () => Promise<void>>();
  /** WhatsApp ids of the calls the AI placed, so they are not taken for missed or answered calls. */
  const placed = new Set<string>();

  /** Nobody took the AI's call: say so in the chat, and send the written follow-up when there is one. */
  async function notReached(callId: string, problem: string) {
    const row = await db.waCall.update({ where: { id: callId }, data: { state: "DONE", missed: true, summary: "No answer" }, include: { chat: { include: everything } } });
    const at = new Date();
    await db.waMessage.create({ data: { chatId: row.chatId, author: "SYSTEM", body: "AI call, no answer", at } });
    const chat = row.chat;
    const send = row.fallback && !chat.noFollowUps && !chat.handover && alone(chat);
    if (send) {
      await db.waMessage.create({ data: { chatId: row.chatId, author: "AI", body: row.fallback!, at: new Date(at.getTime() + 1), delivery: "PENDING" } });
      await db.waChat.update({ where: { id: row.chatId }, data: { lastMessageAt: at } });
    }
    await logEvent({ linkId: row.linkId, chatId: row.chatId, kind: "CALL", outcome: "NO_ANSWER", detail: [problem, send ? "follow-up sent as a message" : ""].filter(Boolean).join("; ") });
  }

  /** Places a queued AI call. False when this phone cannot call right now, so it waits for the next round. */
  async function ring(linkId: string, callId: string): Promise<boolean> {
    const p = phones.get(linkId);
    if (!p || busy.has(linkId) || busy.size >= AT_ONCE || !voiceReady()) return false;
    const { count } = await db.waCall.updateMany({ where: { id: callId, state: "QUEUED" }, data: { state: "RINGING", at: new Date() } });
    if (!count) return false;
    busy.add(linkId);
    let call: VoipCall | undefined;
    let talking = false;
    try {
      const row = await db.waCall.findUniqueOrThrow({ where: { id: callId }, select: { chatId: true, purpose: true } });
      const ready = await prepareCall(row.chatId, { purpose: row.purpose });
      const { chat } = ready;
      if (!chat.link.liveCalls || !assistantOf(chat).allowLiveCalls || chat.link.status !== "CONNECTED" || chat.number !== chat.link.number) throw new Error("AI calls are off for this phone");
      say("AI calls", { link: linkId });
      call = await p.manager.place(`${chat.phone.replace(/^\+/, "")}@s.whatsapp.net`);
      placed.add(call.id);
      call.on("error", (e: Error) => say("call problem", { link: linkId, problem: why(e) }));
      await connected(voip, call, 45_000);
      talking = true;
      await db.waCall.update({ where: { id: callId }, data: { state: "TALKING" } });
      const line = lineOf(voip, call);
      live.set(callId, () => line.hangUp());
      const { spoke } = await talk(callId, ready, line);
      say("AI call over", { link: linkId, spoke });
      if (!spoke) await notReached(callId, "The voice did not start");
    } catch (e) {
      say("AI call not made", { link: linkId, problem: why(e) });
      await call?.hangup().catch(() => {});
      if (talking) await db.waCall.update({ where: { id: callId }, data: { state: "DONE" } }).catch(() => {});
      else await notReached(callId, why(e)).catch(() => {});
    } finally {
      busy.delete(linkId);
      live.delete(callId);
      if (call) setTimeout(() => placed.delete(call!.id), 10 * 60_000);
    }
    return true;
  }

  async function incoming(p: Phone, offer: IncomingCall): Promise<string | undefined> {
    if (offer.isGroup || busy.has(p.linkId) || busy.size >= AT_ONCE || !voiceReady()) return;
    const began = Date.now();
    const number = await p.phoneOf(offer.callerPn, offer.caller, offer.from);
    const found = number ? await callChat(p.linkId, number) : null;
    if (!number || !found || !p.manager.ringing.has(offer.id)) return;
    const chat = await db.waChat.findUniqueOrThrow({ where: { id: found.id }, include: everything });
    if (!chat.link.liveCalls || !assistantOf(chat).allowLiveCalls || !alone(chat)) return;
    busy.add(p.linkId);
    let id = "";
    let call: VoipCall | undefined;
    try {
      const ready: Ready = await prepareCall(chat.id);
      // The person goes first.
      while (Date.now() - began < Math.min(60, Math.max(5, chat.link.ringSeconds)) * 1000 && p.manager.ringing.has(offer.id)) await wait(200);
      if (!p.manager.ringing.has(offer.id)) return;
      p.taken(offer.id);
      say("AI picks up", { link: p.linkId });
      call = await offer.accept();
      call.on("error", (e: Error) => say("call problem", { link: p.linkId, problem: why(e) }));
      await connected(voip, call, 25_000);
      id = (await db.waCall.create({ data: { companyId: chat.companyId, linkId: p.linkId, chatId: chat.id, byAi: true, state: "TALKING" } })).id;
      const line = lineOf(voip, call);
      live.set(id, () => line.hangUp());
      const { spoke } = await talk(id, ready, line);
      say("AI call over", { link: p.linkId, spoke });
      if (spoke) return;
    } catch (e) {
      say("AI could not take the call", { link: p.linkId, problem: why(e) });
      await call?.hangup().catch(() => {});
      // It still rings on the phone, and becomes a missed call by itself.
      if (!call) return;
    } finally {
      busy.delete(p.linkId);
      live.delete(id);
    }
    if (id) await db.waCall.deleteMany({ where: { id } });
    return (await saveMissedCall(p.linkId, number, true)) ?? undefined;
  }

  return {
    busy: () => busy.size,
    ring,
    /** A call the AI placed: its signals are not a contact calling in. */
    placedByAi: (id: string) => placed.has(id),
    /** `missed` gets the message that still needs its sound. */
    attach(p: Phone, missed: (messageId: string) => void) {
      phones.set(p.linkId, p);
      // The first call must not wait for the voice agent to be set up.
      if (voiceReady()) agentId().then(() => say("voice ready"), (e) => say("no voice", { problem: why(e) }));
      p.manager.on("error", (e: Error) => say("call problem", { link: p.linkId, problem: why(e) }));
      p.manager.on("incoming", (offer: IncomingCall) => {
        incoming(p, offer).then((id) => { if (id) missed(id); }).catch((e) => say("call failed", { link: p.linkId, problem: why(e) }));
      });
    },
    has: (linkId: string) => phones.has(linkId),
    async detach(linkId: string) {
      const p = phones.get(linkId);
      phones.delete(linkId);
      await p?.manager.destroy().catch(() => {});
    },
    /** What a stopped worker left behind. */
    clean: () =>
      db.waCall.updateMany({ where: { state: { in: ["RINGING", "TALKING"] } }, data: { state: "DONE", summary: "The WhatsApp worker stopped during this call" } }),
    async stop() {
      await Promise.all([...live.values()].map((end) => end().catch(() => {})));
      await Promise.all([...phones.keys()].map((id) => this.detach(id)));
    },
  };
}
