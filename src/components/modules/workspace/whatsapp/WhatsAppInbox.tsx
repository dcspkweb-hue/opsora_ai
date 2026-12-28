"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Bot, Check, CheckCheck, Clock3, Hand, Mic, PhoneMissed, Search, Send, Sparkles, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge, Button } from "@/components/ui/primitives";
import { Empty, Select, Tabs, Textarea, useToast } from "@/components/ui/kit";
import type { WaChatDetail, WaChatRow } from "@/modules/integrations/whatsapp/service";
import { WA, clock, timeAgo, waFetch } from "./shared";

type Filter = "all" | "needs" | "drafts" | "unread";
const modeLabel = { OFF: "AI off", DRAFT: "AI drafts", AUTO: "AI answers" } as const;

/** The person's own WhatsApp chats: what the AI did, what needs them, drafts to approve, and replies. */
export function WhatsAppInbox({ connected, counts }: { connected: boolean; counts: { needsYou: number; drafts: number; unread: number } }) {
  const toast = useToast();
  const [filter, setFilter] = useState<Filter>(counts.needsYou ? "needs" : "all");
  const [q, setQ] = useState("");
  const [chats, setChats] = useState<WaChatRow[] | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [chat, setChat] = useState<WaChatDetail | null>(null);
  const [text, setText] = useState("");
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);

  const loadList = useCallback(async () => {
    try {
      setChats(await waFetch<WaChatRow[]>(`${WA}/chats?filter=${filter}&q=${encodeURIComponent(q)}`));
    } catch {
      setChats((c) => c ?? []);
    }
  }, [filter, q]);
  const loadChat = useCallback(async (id: string) => {
    try {
      const next = await waFetch<WaChatDetail>(`${WA}/chats/${id}`);
      setChat((prev) => {
        if (!prev || prev.id !== next.id || prev.draft !== next.draft) setDraft(next.draft ?? "");
        return next;
      });
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not open the chat");
      setOpenId(null);
    }
  }, [toast]);

  useEffect(() => {
    const t = setTimeout(loadList, q ? 300 : 0);
    return () => clearTimeout(t);
  }, [loadList, q]);
  useEffect(() => {
    // Fetch the chat the person opened.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (openId) void loadChat(openId);
  }, [openId, loadChat]);
  // New messages arrive through the worker, so the inbox looks again every few seconds while it is visible.
  useEffect(() => {
    const tick = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      void loadList();
      if (openId) void loadChat(openId);
    }, 5000);
    return () => clearInterval(tick);
  }, [loadList, loadChat, openId]);
  // Only the message list scrolls to the newest message, never the page around it.
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [chat?.messages.length, chat?.id]);

  async function act(body: object, done?: string) {
    if (!chat) return;
    setBusy(true);
    try {
      await waFetch(`${WA}/chats/${chat.id}`, { method: "PATCH", body: JSON.stringify(body) });
      if (done) toast(done, "success");
      await Promise.all([loadChat(chat.id), loadList()]);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not update the chat");
    } finally {
      setBusy(false);
    }
  }
  async function send(body: string, fromDraft = false) {
    if (!chat || !body.trim()) return;
    setBusy(true);
    try {
      await waFetch(`${WA}/chats/${chat.id}/messages`, { method: "POST", body: JSON.stringify({ body: body.trim(), fromDraft }) });
      if (fromDraft) setDraft("");
      else setText("");
      await Promise.all([loadChat(chat.id), loadList()]);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not send the message");
    } finally {
      setBusy(false);
    }
  }

  const list = (
    <div className={cn("flex min-h-0 min-w-0 flex-col", openId && "hidden lg:flex")}>
      <Tabs
        value={filter}
        onChange={(v) => setFilter(v)}
        tabs={[
          { id: "all", label: "All" },
          { id: "needs", label: "Needs you", count: counts.needsYou || undefined },
          { id: "drafts", label: "Drafts", count: counts.drafts || undefined },
          { id: "unread", label: "Unread", count: counts.unread || undefined },
        ]}
      />
      <label className="glass-inset mt-3 flex items-center gap-2 rounded-full px-3 py-2">
        <Search size={14} className="text-white/50" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or number" className="w-full bg-transparent text-sm text-white outline-none placeholder:text-white/40" />
      </label>
      <div className="mt-3 max-h-[520px] min-h-0 space-y-1.5 overflow-y-auto pr-1">
        {chats === null ? (
          [0, 1, 2, 3].map((i) => <div key={i} className="h-16 animate-pulse rounded-2xl bg-white/5" />)
        ) : chats.length === 0 ? (
          <Empty text={filter === "all" ? "No chats yet. When someone writes to your linked WhatsApp, it shows up here." : "Nothing here right now."} />
        ) : (
          chats.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setOpenId(c.id)}
              className={cn("flex w-full items-start gap-3 rounded-2xl border p-3 text-left transition", openId === c.id ? "border-gold-400/60 bg-gold-400/10" : "border-white/10 bg-white/[0.03] hover:border-gold-400/40")}
            >
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-emerald-600 text-sm font-bold text-[#fffdf9]">{(c.name || "#").slice(0, 1).toUpperCase()}</span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <b className="truncate text-sm text-white">{c.name || c.phone}</b>
                  <span className="ml-auto shrink-0 text-[11px] text-white/50">{timeAgo(c.lastMessageAt)}</span>
                </span>
                <span className="mt-0.5 block truncate text-xs text-white/60">{c.preview || "—"}</span>
                <span className="mt-1 flex flex-wrap gap-1">
                  {c.needsYou && <Badge tone="red">Needs you</Badge>}
                  {c.hasDraft && <Badge tone="gold">Draft</Badge>}
                  {c.aiMode === "OFF" && <Badge>AI off</Badge>}
                  {c.unread > 0 && <Badge tone="green">{c.unread} new</Badge>}
                </span>
              </span>
            </button>
          ))
        )}
      </div>
    </div>
  );

  const detail = chat && openId ? (
    <div className="flex min-h-[520px] min-w-0 flex-col overflow-hidden rounded-3xl border border-white/10 bg-white/[0.02]">
      <div className="flex flex-wrap items-center gap-2 border-b border-white/10 p-3">
        <button type="button" onClick={() => { setOpenId(null); setChat(null); }} className="grid size-8 place-items-center rounded-full hover:bg-white/10 lg:hidden" aria-label="Back to chats">
          <ArrowLeft size={16} />
        </button>
        <div className="min-w-0 flex-1">
          <b className="block truncate text-sm text-white">{chat.name || chat.phone}</b>
          <span className="text-xs text-white/55">{chat.name ? chat.phone : "WhatsApp contact"}</span>
        </div>
        <Select
          aria-label="AI in this chat"
          value={chat.aiMode ?? ""}
          disabled={busy}
          onChange={(e) => void act({ aiMode: e.target.value === "" ? null : e.target.value }, "Chat setting saved")}
          className="h-9 w-auto max-w-full py-1 text-xs"
        >
          <option value="">Default ({modeLabel[chat.linkMode]})</option>
          <option value="AUTO">AI answers</option>
          <option value="DRAFT">AI drafts</option>
          <option value="OFF">AI off</option>
        </Select>
      </div>

      {chat.needsYou && (
        <div className="m-3 flex flex-wrap items-center gap-2 rounded-2xl border border-red-400/40 bg-red-500/10 p-3 text-sm text-red-700">
          <Hand size={16} />
          <span className="min-w-0 flex-1">The AI handed this chat to you: <b>{chat.needsYou}</b>. Reply yourself, or let the AI continue.</span>
          <Button variant="glass" className="h-8 px-3 text-xs" disabled={busy} onClick={() => void act({ resolve: true }, "The AI will answer here again")}>
            <Bot size={13} /> Let AI continue
          </Button>
        </div>
      )}

      <div ref={scroller} className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3" style={{ maxHeight: 440 }}>
        {chat.messages.map((m) =>
          m.author === "SYSTEM" ? (
            <div key={m.id} className="flex justify-center px-2">
              <span className="inline-flex max-w-full items-start gap-1.5 rounded-2xl bg-white/10 px-3 py-1 text-center text-[11px] text-white/70 [overflow-wrap:anywhere]">
                {m.body.startsWith("Missed") ? <PhoneMissed size={11} className="mt-0.5 shrink-0" /> : <Sparkles size={11} className="mt-0.5 shrink-0" />}
                <span className="min-w-0">{m.body} · {clock(m.at)}</span>
              </span>
            </div>
          ) : (
            <div key={m.id} className={cn("flex", m.author === "CONTACT" ? "justify-start" : "justify-end")}>
              <div
                className={cn(
                  "min-w-0 max-w-[85%] rounded-2xl px-3 py-2 text-sm leading-relaxed shadow-sm sm:max-w-[75%]",
                  m.author === "CONTACT" ? "rounded-bl-md bg-white/10 text-white" : m.author === "AI" ? "rounded-br-md bg-gold-400/20 text-white ring-1 ring-gold-400/30" : "rounded-br-md bg-emerald-600 text-[#fffdf9]",
                )}
              >
                {m.author === "AI" && (
                  <span className="mb-0.5 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-gold-700">
                    <Bot size={11} /> AI
                  </span>
                )}
                {m.hasVoice && (
                  <audio controls preload="none" src={`${WA}/messages/${m.id}/voice`} className="mb-1 h-8 w-56 max-w-full" />
                )}
                <span className="whitespace-pre-wrap [overflow-wrap:anywhere]">{m.body.replace(/^Voice message: /, "")}</span>
                <span className={cn("mt-1 flex items-center justify-end gap-1 text-[10px]", m.author === "PERSON" ? "text-[#fffdf9]/75" : "text-white/50")}>
                  {m.hasVoice && <Mic size={10} />}
                  {clock(m.at)}
                  {m.author !== "CONTACT" && <Delivery state={m.delivery} />}
                </span>
              </div>
            </div>
          ),
        )}
      </div>

      {chat.draft !== null && (
        <div className="mx-3 mb-2 rounded-2xl border border-gold-400/40 bg-gold-400/10 p-3">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-gold-700">
            <Sparkles size={13} /> AI draft: check it, edit if needed, then send
          </span>
          <Textarea value={draft} onChange={(e) => setDraft(e.target.value)} className="mt-2 min-h-20 text-sm" />
          <div className="mt-2 flex flex-wrap justify-end gap-2">
            <Button variant="ghost" className="h-8 px-3 text-xs" disabled={busy} onClick={() => void act({ discardDraft: true }, "Draft discarded")}>
              <X size={13} /> Discard
            </Button>
            <Button variant="gold" className="h-8 px-3 text-xs" disabled={busy || !draft.trim() || !chat.canSend} onClick={() => void send(draft, true)}>
              <Send size={13} /> Send draft
            </Button>
          </div>
        </div>
      )}

      <form
        className="flex items-end gap-2 border-t border-white/10 p-3"
        onSubmit={(e) => {
          e.preventDefault();
          void send(text);
        }}
      >
        <Textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void send(text);
            }
          }}
          placeholder={chat.canSend ? "Write a reply… (the AI takes over again right after)" : "Your phone is not connected, so you can't reply from here"}
          disabled={!chat.canSend || busy}
          className="min-h-11 min-w-0 flex-1 text-sm"
          rows={1}
        />
        <Button variant="gold" type="submit" disabled={!chat.canSend || busy || !text.trim()} className="h-11 shrink-0 px-4" aria-label="Send">
          <Send size={15} />
        </Button>
      </form>
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 pb-3 text-[11px] text-white/55">
        <span className="min-w-0">{chat.noFollowUps ? "No follow-ups: the contact asked not to be messaged." : chat.followUps ? `${chat.followUps} follow-up${chat.followUps === 1 ? "" : "s"} sent since their last message.` : "Follow-ups follow your settings."}</span>
        <button type="button" className="font-semibold text-gold-700 hover:underline" disabled={busy} onClick={() => void act({ noFollowUps: !chat.noFollowUps }, chat.noFollowUps ? "Follow-ups allowed again" : "Follow-ups stopped for this chat")}>
          {chat.noFollowUps ? "Allow follow-ups" : "Stop follow-ups"}
        </button>
      </div>
    </div>
  ) : (
    <div className="hidden min-h-[520px] place-items-center rounded-3xl border border-dashed border-white/15 p-8 text-center text-sm text-white/55 lg:grid">
      <div>
        <Bot size={28} className="mx-auto mb-2 text-gold-600" />
        Pick a chat to see what the AI said, approve drafts and reply.
        {!connected && <p className="mt-2 text-xs text-red-600">Your phone is not connected: you can read chats but not send.</p>}
      </div>
    </div>
  );

  return (
    <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
      {list}
      {detail}
    </div>
  );
}

function Delivery({ state }: { state: string | null }) {
  if (state === "READ") return <CheckCheck size={12} className="text-sky-500" aria-label="Read" />;
  if (state === "DELIVERED") return <CheckCheck size={12} aria-label="Delivered" />;
  if (state === "SENT") return <Check size={12} aria-label="Sent" />;
  if (state === "FAILED") return <span className="font-semibold text-red-600">Not sent</span>;
  if (state === "PENDING" || state === "SENDING" || state === "HELD") return <Clock3 size={11} aria-label="Sending" />;
  return null;
}
