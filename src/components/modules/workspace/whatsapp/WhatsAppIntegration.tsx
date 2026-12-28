"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Activity, AlertTriangle, Bot, CheckCircle2, Loader2, MessageCircle, Phone, PhoneCall, PhoneMissed, QrCode, Server, Settings2, Smartphone, Sparkles, Unlink, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge, Button } from "@/components/ui/primitives";
import { Empty, Field, Input, Select, Tabs, Textarea, useConfirm, useToast } from "@/components/ui/kit";
import type { WhatsAppState } from "@/modules/integrations/whatsapp/service";
import { WhatsAppInbox } from "./WhatsAppInbox";
import { Toggle, WA, timeAgo, waFetch } from "./shared";

type View = "connection" | "inbox" | "behaviour" | "assistant" | "calls" | "activity" | "team";
type LinkSettings = NonNullable<WhatsAppState["link"]>["settings"];
type Assistant = WhatsAppState["assistant"];

const defaults: LinkSettings = { aiMode: "AUTO", historyAi: true, voiceReplies: true, missedCallVoice: true, liveCalls: true, ringSeconds: 20, followUps: true, followUpHours: 48, maxFollowUps: 2, callFollowUps: true };
const busyStates = new Set(["WAITING", "SCAN", "RECONNECTING", "STOPPING"]);

/** Settings → Integrations → WhatsApp: link a phone by QR code, and everything the AI does on it. */
export function WhatsAppIntegration({ initialView }: { initialView?: string }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [data, setData] = useState<WhatsAppState | null>(null);
  const [error, setError] = useState("");
  const [view, setView] = useState<View>(() => (["inbox", "behaviour", "assistant", "calls", "activity", "team"].includes(initialView ?? "") ? (initialView as View) : "connection"));
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await waFetch<WhatsAppState>(WA));
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load WhatsApp");
    }
  }, []);
  useEffect(() => {
    // Fetch on mount: the state lives on the server and the worker.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);
  const status = data?.link?.status ?? "OFF";
  // While a QR code is coming or waiting, look every 2 seconds; otherwise every 20.
  useEffect(() => {
    const tick = setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, busyStates.has(status) ? 2000 : 20_000);
    return () => clearInterval(tick);
  }, [load, status]);

  async function linkPhone() {
    setBusy(true);
    try {
      await waFetch(`${WA}/link`, { method: "POST" });
      setView("connection");
      await load();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not start linking");
    } finally {
      setBusy(false);
    }
  }
  async function unlinkPhone(linkId?: string, who?: string) {
    const ok = await confirm({
      title: linkId ? `Unlink ${who ?? "this phone"}?` : "Unlink your WhatsApp?",
      message: linkId ? "Their phone is logged out of Opsora. Their chats stay private to them." : "The AI stops answering and Opsora is logged out of your WhatsApp. Your chats stay here.",
      confirmLabel: "Unlink",
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      await waFetch(linkId ? `${WA}/links/${linkId}` : `${WA}/link`, { method: "DELETE" });
      toast("WhatsApp unlinked", "success");
      await load();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not unlink");
    } finally {
      setBusy(false);
    }
  }

  if (!data)
    return error ? (
      <div className="rounded-2xl border border-red-400/40 bg-red-500/10 p-4 text-sm text-red-700">{error}</div>
    ) : (
      <div className="space-y-3">
        <div className="h-16 animate-pulse rounded-2xl bg-white/5" />
        <div className="h-56 animate-pulse rounded-2xl bg-white/5" />
      </div>
    );

  const connected = status === "CONNECTED";
  const views: { id: View; label: string; count?: number }[] = [
    { id: "connection", label: "Connection" },
    { id: "inbox", label: "Inbox", count: data.stats.needsYou + data.stats.drafts || undefined },
    { id: "behaviour", label: "My AI settings" },
    { id: "assistant", label: "AI assistant" },
    { id: "calls", label: "Calls" },
    { id: "activity", label: "Activity" },
    ...(data.canConfigure ? [{ id: "team" as const, label: "Team phones", count: data.team.length || undefined }] : []),
  ];

  return (
    <div className="min-w-0 space-y-4">
      {/* Status strip */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatusTile icon={<Smartphone size={16} />} label="Your phone" tone={connected ? "good" : status === "OFF" ? "idle" : "warn"} value={statusText[status]} hint={connected && data.link?.number ? `${data.link.number}` : data.link?.problem || undefined} />
        <StatusTile icon={<Server size={16} />} label="WhatsApp worker" tone={data.server.online ? "good" : "bad"} value={data.server.online ? "Online" : "Offline"} hint={data.server.online ? [data.server.ai && "AI", data.server.voice && "Voice", data.server.calls && "Live calls"].filter(Boolean).join(" · ") || "No AI keys yet" : "Waiting for the server to come online"} />
        <StatusTile icon={<MessageCircle size={16} />} label="Chats" tone="idle" value={String(data.stats.chats)} hint={data.stats.unread ? `${data.stats.unread} unread` : "All read"} />
        <StatusTile icon={<Sparkles size={16} />} label="Waiting for you" tone={data.stats.needsYou ? "bad" : data.stats.drafts ? "warn" : "good"} value={String(data.stats.needsYou + data.stats.drafts)} hint={`${data.stats.needsYou} need you · ${data.stats.drafts} drafts`} />
      </div>

      <Tabs tabs={views} value={view} onChange={setView} />

      {view === "connection" && <Connection data={data} busy={busy} onLink={linkPhone} onUnlink={() => unlinkPhone()} />}
      {view === "inbox" && (data.link ? <WhatsAppInbox connected={connected} counts={data.stats} /> : <Empty text="Link your WhatsApp first (Connection tab), then your chats show up here." />)}
      {view === "behaviour" && <Behaviour key={JSON.stringify(data.link?.settings ?? defaults)} initial={data.link?.settings ?? defaults} server={data.server} assistant={data.assistant} onSaved={load} />}
      {view === "assistant" && <AssistantForm key={JSON.stringify(data.assistant)} initial={data.assistant} voices={data.voices} canEdit={data.canConfigure} onSaved={load} />}
      {view === "calls" && <Calls calls={data.calls} />}
      {view === "activity" && <ActivityList events={data.events} />}
      {view === "team" && data.canConfigure && <Team team={data.team} busy={busy} onUnlink={(id, who) => unlinkPhone(id, who)} />}
    </div>
  );
}

const statusText: Record<string, string> = { OFF: "Not linked", WAITING: "Preparing QR code…", SCAN: "Scan the QR code", CONNECTED: "Connected", RECONNECTING: "Reconnecting…", STOPPING: "Unlinking…" };

function StatusTile({ icon, label, value, hint, tone }: { icon: ReactNode; label: string; value: string; hint?: string; tone: "good" | "bad" | "warn" | "idle" }) {
  const dot = { good: "bg-emerald-500", bad: "bg-red-500", warn: "bg-gold-400", idle: "bg-white/30" }[tone];
  return (
    <div className="glass-inset rounded-2xl p-3.5">
      <span className="flex items-center gap-2 text-xs font-medium text-white/60">
        {icon} {label}
        <span className={cn("ml-auto size-2 rounded-full", dot, tone === "good" && "animate-pulse")} />
      </span>
      <b className="mt-1.5 block truncate text-base text-white">{value}</b>
      {hint && <span className="mt-0.5 block truncate text-xs text-white/55">{hint}</span>}
    </div>
  );
}

function Connection({ data, busy, onLink, onUnlink }: { data: WhatsAppState; busy: boolean; onLink: () => void; onUnlink: () => void }) {
  const link = data.link;
  const status = link?.status ?? "OFF";
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_minmax(280px,360px)]">
      <div className="space-y-4">
        {!data.server.online && (
          <div className="flex gap-3 rounded-2xl border border-gold-400/50 bg-gold-400/10 p-4 text-sm text-white">
            <AlertTriangle size={18} className="mt-0.5 shrink-0 text-gold-700" />
            <div>
              <b>The WhatsApp worker is offline.</b>
              <p className="mt-1 text-white/70">WhatsApp needs one always-on process to hold the connection. It runs on the Opsora server and starts by itself after an update, usually within a minute. Linking starts as soon as it is online. If it stays offline, ask your administrator to check the server settings.</p>
            </div>
          </div>
        )}
        <div className="glass-inset rounded-3xl p-5">
          <h3 className="flex items-center gap-2 text-base font-semibold text-white">
            <Bot size={18} className="text-gold-600" /> Your WhatsApp, answered by AI
          </h3>
          <ul className="mt-3 grid gap-2 text-sm text-white/75 sm:grid-cols-2">
            {[
              "Replies to messages in the contact's own language",
              "Drafts for you to approve, or answers by itself",
              "Opens tickets, sends leave requests and hands hard cases to you",
              "Follows up politely when a chat goes quiet",
              "Voice messages: listens and replies with voice",
              "Missed and live calls, with an ElevenLabs voice",
            ].map((t) => (
              <li key={t} className="flex items-start gap-2">
                <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-emerald-600" /> {t}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-white/55">Your chats are private to you: not even the owner can read them. Groups, status and channels are ignored. The AI never starts a chat on its own and never sends bulk messages.</p>
        </div>
        {status === "CONNECTED" && link && (
          <div className="flex flex-wrap items-center gap-3 rounded-3xl border border-emerald-500/40 bg-emerald-500/10 p-5">
            <span className="grid size-11 place-items-center rounded-2xl bg-emerald-600 text-[#fffdf9]">
              <Phone size={20} />
            </span>
            <div className="min-w-0 flex-1">
              <b className="block text-white">Connected as {link.number}</b>
              <span className="text-xs text-white/60">Linked {link.connectedAt ? timeAgo(link.connectedAt) : ""} · The AI is {link.settings.aiMode === "OFF" ? "off" : link.settings.aiMode === "DRAFT" ? "writing drafts" : "answering"}</span>
            </div>
            <Button variant="glass" disabled={busy} onClick={onUnlink}>
              <Unlink size={15} /> Unlink
            </Button>
          </div>
        )}
        {link?.problem && status === "OFF" && <div className="rounded-2xl border border-red-400/40 bg-red-500/10 p-3 text-sm text-red-700">{link.problem}</div>}
      </div>

      <div className="glass-inset flex flex-col items-center justify-center rounded-3xl p-5 text-center">
        {status === "SCAN" && link?.qr ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element -- a data URL QR code made by the worker */}
            <img src={link.qr} alt="WhatsApp QR code" width={260} height={260} className="rounded-2xl bg-[#fffdf9] p-2 shadow-lg" />
            <ol className="mt-4 space-y-1 text-left text-xs text-white/70">
              <li>1. Open WhatsApp on your phone</li>
              <li>2. Tap Settings (iPhone) or ⋮ (Android) → Linked devices</li>
              <li>3. Tap Link a device and scan this code</li>
            </ol>
            <Button variant="ghost" className="mt-3 text-xs" disabled={busy} onClick={onUnlink}>
              Cancel
            </Button>
          </>
        ) : status === "WAITING" || status === "RECONNECTING" || status === "STOPPING" ? (
          <>
            <Loader2 size={34} className="animate-spin text-gold-600" />
            <b className="mt-3 text-white">{statusText[status]}</b>
            <p className="mt-1 text-xs text-white/60">{status === "WAITING" ? (data.server.online ? "The QR code appears here in a few seconds." : "Waiting for the WhatsApp worker to come online.") : "This takes a few seconds."}</p>
            {status === "WAITING" && (
              <Button variant="ghost" className="mt-3 text-xs" disabled={busy} onClick={onUnlink}>
                Cancel
              </Button>
            )}
          </>
        ) : status === "CONNECTED" ? (
          <>
            <span className="grid size-16 place-items-center rounded-full bg-emerald-500/15 text-emerald-600">
              <CheckCircle2 size={34} />
            </span>
            <b className="mt-3 text-white">WhatsApp is linked</b>
            <p className="mt-1 text-xs text-white/60">Keep your phone online now and then: WhatsApp unlinks devices after about 14 days without the phone.</p>
          </>
        ) : (
          <>
            <span className="grid size-16 place-items-center rounded-full bg-gold-400/15 text-gold-700">
              <QrCode size={32} />
            </span>
            <b className="mt-3 text-white">Link your WhatsApp</b>
            <p className="mt-1 max-w-64 text-xs text-white/60">Works with WhatsApp and WhatsApp Business. You scan a QR code, like WhatsApp Web.</p>
            <Button variant="gold" className="mt-4" disabled={busy} onClick={onLink}>
              <QrCode size={15} /> Show QR code
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

function Behaviour({ initial, server, assistant, onSaved }: { initial: LinkSettings; server: WhatsAppState["server"]; assistant: Assistant; onSaved: () => Promise<void> }) {
  const toast = useToast();
  const [s, setS] = useState(initial);
  const [saving, setSaving] = useState(false);
  const set = <K extends keyof LinkSettings>(k: K, v: LinkSettings[K]) => setS((x) => ({ ...x, [k]: v }));
  const changed = JSON.stringify(s) !== JSON.stringify(initial);
  async function save() {
    setSaving(true);
    try {
      await waFetch(`${WA}/settings`, { method: "PATCH", body: JSON.stringify(s) });
      toast("WhatsApp settings saved", "success");
      await onSaved();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not save");
    } finally {
      setSaving(false);
    }
  }
  const modes = [
    { id: "OFF", title: "Off", text: "The AI does nothing. Chats are still saved here." },
    { id: "DRAFT", title: "Drafts", text: "The AI writes a reply; you check it and press send." },
    { id: "AUTO", title: "Answers by itself", text: assistant.answerWhen === "AFTER_HOURS" ? `Answers outside business hours (${assistant.hoursFrom}–${assistant.hoursTo}); drafts during them.` : "Answers right away, any time. Hands over what it can't handle." },
  ] as const;
  return (
    <div className="space-y-5">
      <section>
        <h4 className="text-sm font-semibold text-white">How the AI handles your chats</h4>
        <div className="mt-2 grid gap-2 md:grid-cols-3">
          {modes.map((m) => (
            <button key={m.id} type="button" onClick={() => set("aiMode", m.id)} className={cn("rounded-2xl border p-4 text-left transition", s.aiMode === m.id ? "border-gold-400 bg-gold-400/15 shadow-[0_8px_24px_-14px_rgba(251,174,68,0.9)]" : "border-white/10 bg-white/[0.03] hover:border-gold-400/40")}>
              <b className="text-sm text-white">{m.title}</b>
              <span className="mt-1 block text-xs text-white/60">{m.text}</span>
            </button>
          ))}
        </div>
        <div className="mt-2">
          <Toggle checked={s.historyAi} onChange={(v) => set("historyAi", v)} label="AI in chats from before linking" hint="On: the AI also answers in chats you already had before linking. Off keeps it out of those (maybe personal) chats; you can still turn it on per chat in the Inbox." />
        </div>
      </section>

      <section className="space-y-2">
        <h4 className="text-sm font-semibold text-white">Follow-ups</h4>
        <Toggle checked={s.followUps} onChange={(v) => set("followUps", v)} label="Follow up when a chat goes quiet" hint="Only in chats where the AI answers by itself, the contact wrote first, and we wrote last. Business hours only, at most 20 a day, never after someone says stop." />
        {s.followUps && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Wait before following up" hint="Hours without a reply">
              <Select value={s.followUpHours} onChange={(e) => set("followUpHours", Number(e.target.value))}>
                {[2, 4, 8, 12, 24, 48, 72].map((h) => (
                  <option key={h} value={h}>
                    {h < 24 ? `${h} hours` : `${h / 24} day${h === 24 ? "" : "s"}`}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="sm:col-span-2">
              <Toggle
                checked={s.callFollowUps}
                onChange={(v) => set("callFollowUps", v)}
                label="Follow up with an AI call"
                hint={s.liveCalls && assistant.allowLiveCalls ? "The AI calls the contact on WhatsApp first. When nobody answers, it sends the follow-up as a message." : "Needs 'AI takes and makes calls' below. Until then, follow-ups go out as messages."}
              />
            </div>
            <Field label="Most follow-ups per chat" hint="Counted again after each reply">
              <Select value={s.maxFollowUps} onChange={(e) => set("maxFollowUps", Number(e.target.value))}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        )}
      </section>

      <section className="space-y-2">
        <h4 className="flex items-center gap-2 text-sm font-semibold text-white">
          Voice and calls {!server.voice && <Badge tone="gold">Needs the ElevenLabs key on the worker</Badge>}
        </h4>
        <Toggle checked={s.voiceReplies} onChange={(v) => set("voiceReplies", v)} label="Reply to voice messages with voice" hint="The AI listens to voice messages (they are written down for you too) and answers with a voice note." />
        <Toggle checked={s.missedCallVoice} onChange={(v) => set("missedCallVoice", v)} label="Voice message after a missed call" hint="When you miss a call, the caller gets a short voice note asking them to send a voice message or write." />
        <Toggle
          checked={s.liveCalls}
          onChange={(v) => set("liveCalls", v)}
          label="AI takes and makes calls"
          hint={assistant.allowLiveCalls ? "After the rings below, the AI picks up the calls you miss. It also calls contacts on WhatsApp when they ask to be called. It says it is an AI, and every call is written down." : "Your owner or admin must first allow live calls in the AI assistant tab."}
          disabled={!assistant.allowLiveCalls}
        />
        {s.liveCalls && assistant.allowLiveCalls && (
          <Field label="Let it ring first" hint="Seconds before the AI picks up">
            <Select value={s.ringSeconds} onChange={(e) => set("ringSeconds", Number(e.target.value))}>
              {[10, 15, 20, 25, 30, 40].map((n) => (
                <option key={n} value={n}>
                  {n} seconds
                </option>
              ))}
            </Select>
          </Field>
        )}
      </section>

      <div className="flex justify-end">
        <Button variant="gold" disabled={!changed || saving} onClick={save}>
          {saving ? <Loader2 size={15} className="animate-spin" /> : <Settings2 size={15} />} Save settings
        </Button>
      </div>
    </div>
  );
}

function AssistantForm({ initial, voices, canEdit, onSaved }: { initial: Assistant; voices: string[]; canEdit: boolean; onSaved: () => Promise<void> }) {
  const toast = useToast();
  const [a, setA] = useState(initial);
  const [saving, setSaving] = useState(false);
  const set = <K extends keyof Assistant>(k: K, v: Assistant[K]) => setA((x) => ({ ...x, [k]: v }));
  const changed = JSON.stringify(a) !== JSON.stringify(initial);
  async function save() {
    setSaving(true);
    try {
      await waFetch(`${WA}/assistant`, { method: "PUT", body: JSON.stringify(a) });
      toast("AI assistant saved", "success");
      await onSaved();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not save");
    } finally {
      setSaving(false);
    }
  }
  return (
    <fieldset disabled={!canEdit} className="space-y-4">
      {!canEdit && <p className="rounded-2xl bg-white/5 p-3 text-xs text-white/65">Your owner or admin sets up the company&apos;s assistant. It is shared by everyone who links WhatsApp.</p>}
      <div className="grid gap-3 md:grid-cols-3">
        <Field label="Assistant name">
          <Input value={a.name} maxLength={40} onChange={(e) => set("name", e.target.value)} />
        </Field>
        <Field label="Voice (ElevenLabs)">
          <Select value={a.voice} onChange={(e) => set("voice", e.target.value)}>
            {voices.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </Select>
        </Field>
        <Field label="Answers by itself">
          <Select value={a.answerWhen} onChange={(e) => set("answerWhen", e.target.value as Assistant["answerWhen"])}>
            <option value="ALWAYS">Any time</option>
            <option value="AFTER_HOURS">Only outside business hours</option>
          </Select>
        </Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Business hours from">
          <Input type="time" value={a.hoursFrom} onChange={(e) => set("hoursFrom", e.target.value)} />
        </Field>
        <Field label="Business hours to">
          <Input type="time" value={a.hoursTo} onChange={(e) => set("hoursTo", e.target.value)} />
        </Field>
      </div>
      <Field label="What the AI knows about your business" hint="Services, prices, timings, branches, delivery, policies, FAQs. The AI uses only this, so the more you write, the better it answers.">
        <Textarea value={a.about} maxLength={6000} onChange={(e) => set("about", e.target.value)} className="min-h-40" placeholder={"We are … in Lahore and Karachi.\nOpening hours: Mon–Sat 10:00–22:00.\nDelivery: free above Rs 2,000.\nJobs: send your CV to …"} />
      </Field>
      <Field label="Extra instructions" hint="Tone and dos and don'ts, e.g. 'Always greet with Assalam o Alaikum', 'Never discuss salaries'.">
        <Textarea value={a.instructions} maxLength={2000} onChange={(e) => set("instructions", e.target.value)} />
      </Field>
      <Field label="Words that always go to a person" hint="Comma separated. When a contact uses one, the AI stops and hands the chat to you.">
        <Input value={a.handoverWords} maxLength={500} onChange={(e) => set("handoverWords", e.target.value)} />
      </Field>
      <Toggle checked={a.teamAnswers} onChange={(v) => set("teamAnswers", v)} label="Help your own employees too" hint="When the number belongs to an active employee, the AI can tell them about their own shifts and leave. Never about anyone else." />
      <Toggle checked={a.allowLiveCalls} onChange={(v) => set("allowLiveCalls", v)} label="Allow live AI calls" hint="Lets each person turn on 'AI takes and makes calls'. Uses ElevenLabs minutes." />
      {a.allowLiveCalls && (
        <Field label="Longest AI call">
          <Select value={a.maxCallMinutes} onChange={(e) => set("maxCallMinutes", Number(e.target.value))}>
            {[1, 2, 3, 5, 7, 10].map((n) => (
              <option key={n} value={n}>
                {n} minute{n === 1 ? "" : "s"}
              </option>
            ))}
          </Select>
        </Field>
      )}
      {canEdit && (
        <div className="flex justify-end">
          <Button variant="gold" disabled={!changed || saving} onClick={save}>
            {saving ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />} Save assistant
          </Button>
        </div>
      )}
    </fieldset>
  );
}

function Calls({ calls }: { calls: WhatsAppState["calls"] }) {
  if (!calls.length) return <Empty text="No WhatsApp calls yet. Missed calls and calls the AI took show up here." />;
  return (
    <div className="space-y-2">
      {calls.map((c) => (
        <div key={c.id} className="flex items-start gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
          <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl", c.missed ? "bg-red-500/15 text-red-600" : c.byAi ? "bg-gold-400/20 text-gold-700" : "bg-emerald-500/15 text-emerald-600")}>
            {c.missed ? <PhoneMissed size={16} /> : c.byAi ? <Bot size={16} /> : <PhoneCall size={16} />}
          </span>
          <div className="min-w-0 flex-1">
            <span className="flex items-center gap-2">
              <b className="truncate text-sm text-white">{c.who}</b>
              <span className="ml-auto text-xs text-white/50">{timeAgo(c.at)}</span>
            </span>
            <span className="text-xs text-white/60">
              {c.missed ? "Missed call" : c.byAi ? "Answered by AI" : "Answered by you"}
              {c.seconds ? ` · ${Math.max(1, Math.round(c.seconds / 60))} min` : ""}
            </span>
            {c.summary && !c.missed && <p className="mt-1 whitespace-pre-wrap text-sm text-white/80">{c.summary}</p>}
          </div>
        </div>
      ))}
    </div>
  );
}

const kindText: Record<string, string> = { TOOL: "Action in Opsora", TEXT: "Message", VOICE: "Voice message", CALL: "Live call", MISSED_CALL: "Missed call", FOLLOW_UP: "Follow-up" };
const outcomeTone: Record<string, "green" | "gold" | "red" | "navy"> = { ANSWERED: "green", DONE: "green", CALLING: "gold", NO_ANSWER: "navy", DRAFTED: "gold", HANDED_OVER: "red", FAILED: "red", SKIPPED: "navy" };
const outcomeText: Record<string, string> = { ANSWERED: "Sent", DONE: "Done", CALLING: "Calling", NO_ANSWER: "No answer", DRAFTED: "Draft", HANDED_OVER: "Handed to you", FAILED: "Failed", SKIPPED: "Skipped" };

function ActivityList({ events }: { events: WhatsAppState["events"] }) {
  if (!events.length) return <Empty text="Nothing yet. Every answer, draft, follow-up and call of the AI is listed here." />;
  return (
    <div className="space-y-1.5">
      {events.map((e) => (
        <div key={e.id} className="flex flex-wrap items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-sm">
          <Activity size={14} className="text-gold-600" />
          <b className="text-white">{kindText[e.kind] ?? e.kind}</b>
          <Badge tone={outcomeTone[e.outcome] ?? "navy"}>{outcomeText[e.outcome] ?? e.outcome}</Badge>
          {e.detail && <span className="min-w-0 flex-1 truncate text-xs text-white/60">{e.detail}</span>}
          <span className="ml-auto text-xs text-white/45">
            {e.ms ? `${(e.ms / 1000).toFixed(1)}s · ` : ""}
            {timeAgo(e.at)}
          </span>
        </div>
      ))}
    </div>
  );
}

function Team({ team, busy, onUnlink }: { team: WhatsAppState["team"]; busy: boolean; onUnlink: (id: string, who: string) => void }) {
  if (!team.length) return <Empty text="Nobody in your company has linked WhatsApp yet." />;
  return (
    <div className="space-y-2">
      <p className="text-xs text-white/60">Who has WhatsApp linked. You can unlink a phone (for example when someone leaves), but you can never read their chats.</p>
      {team.map((t) => (
        <div key={t.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
          <Users size={16} className="text-gold-600" />
          <div className="min-w-0 flex-1">
            <b className="block truncate text-sm text-white">{t.name}</b>
            <span className="text-xs text-white/55">
              {t.number || "No number yet"} · {statusText[t.status] ?? t.status}
              {t.connectedAt ? ` · since ${timeAgo(t.connectedAt)}` : ""}
            </span>
          </div>
          <Button variant="glass" className="h-8 px-3 text-xs" disabled={busy || t.status === "STOPPING"} onClick={() => onUnlink(t.id, t.name)}>
            <Unlink size={13} /> Unlink
          </Button>
        </div>
      ))}
    </div>
  );
}
