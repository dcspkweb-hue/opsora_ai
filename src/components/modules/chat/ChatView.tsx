"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Eye, LogOut, MessageSquarePlus, Send, ShieldCheck, Users } from "lucide-react";
import { Avatar, Empty, Field, Input, Modal, Tabs, Textarea, useConfirm, useToast } from "@/components/ui/kit";
import { Badge, Button } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

type Person = { userId: string; name: string; role: string; jobTitle: string | null; avatarUrl: string | null };
type Pending = { employeeId: string; name: string; jobTitle: string | null };
type Room = { id: string; kind: "DIRECT" | "GROUP"; title: string; otherUserId: string | null; memberCount: number; lastMessage: { body: string; mine: boolean; at: string } | null; lastMessageAt: string; unread: number };
type Message = { id: string; body: string; mine: boolean; sender: string; avatarUrl: string | null; at: string };
type Thread = { room: { id: string; kind: "DIRECT" | "GROUP"; title: string; canManage: boolean; members: Person[] }; messages: Message[] };
type LogRoom = { id: string; kind: "DIRECT" | "GROUP"; title: string; members: string[]; messages: number; lastMessageAt: string };
type LogThread = { room: { id: string; kind: string; title: string }; messages: { id: string; body: string; sender: string; at: string }[] };

const time = (iso: string) => {
  const d = new Date(iso);
  const today = new Date().toDateString() === d.toDateString();
  return d.toLocaleString("en-GB", today ? { hour: "2-digit", minute: "2-digit" } : { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
};

async function api<T = unknown>(url: string, method = "GET", body?: unknown): Promise<T> {
  const r = await fetch(url, { method, cache: "no-store", headers: body ? { "content-type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error ?? "Something went wrong");
  return data as T;
}

export function ChatView({ rooms: initialRooms, people, isOwner, pending, company }: { rooms: Room[]; people: Person[]; isOwner: boolean; pending: Pending[]; company: string }) {
  const [tab, setTab] = useState<"chats" | "logs">("chats");
  return (
    <div className="space-y-4">
      {isOwner && (
        <Tabs
          tabs={[
            { id: "chats", label: "My chats" },
            { id: "logs", label: "All conversations (owner)" },
          ]}
          value={tab}
          onChange={setTab}
        />
      )}
      {tab === "chats" ? <Chats initialRooms={initialRooms} people={people} pending={pending} company={company} /> : <OwnerLogs />}
    </div>
  );
}

/* ---------------- the user's own chats ---------------- */

function Chats({ initialRooms, people: initialPeople, pending: initialPending, company }: { initialRooms: Room[]; people: Person[]; pending: Pending[]; company: string }) {
  // The company list keeps itself current: new employees and accepted invitations appear on their own.
  const [directory, setDirectory] = useState({ people: initialPeople, pending: initialPending });
  const { people, pending } = directory;
  useEffect(() => {
    const load = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        setDirectory(await api<{ people: Person[]; pending: Pending[] }>("/api/v1/chat/people"));
      } catch {
        /* keep the list we have */
      }
    };
    const t = window.setInterval(load, 15_000);
    window.addEventListener("focus", load);
    return () => {
      window.clearInterval(t);
      window.removeEventListener("focus", load);
    };
  }, []);
  const [q, setQ] = useState("");
  const match = (text: string) => text.toLowerCase().includes(q.trim().toLowerCase());
  const [rooms, setRooms] = useState(initialRooms);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const toast = useToast();

  const loadRooms = useCallback(async () => {
    try {
      setRooms(await api<Room[]>("/api/v1/chat/rooms"));
    } catch {
      /* keep the list we have */
    }
  }, []);

  useEffect(() => {
    const t = window.setInterval(() => {
      if (document.visibilityState === "visible") void loadRooms();
    }, 8_000);
    return () => window.clearInterval(t);
  }, [loadRooms]);

  const openDirect = async (userId: string) => {
    try {
      const r = await api<{ id: string }>("/api/v1/chat/rooms", "POST", { kind: "DIRECT", userId });
      setStarting(false);
      await loadRooms();
      setActiveId(r.id);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't open the chat", "error");
    }
  };

  return (
    <div className="glass grid h-[calc(100dvh-230px)] min-h-[480px] overflow-hidden rounded-[var(--radius-glass)] md:grid-cols-[320px_1fr]">
      <aside className={cn("flex min-h-0 flex-col border-white/10 md:border-r", activeId && "hidden md:flex")}>
        <div className="flex items-center justify-between gap-2 border-b border-white/10 p-3">
          <p className="px-1 text-sm font-semibold">Conversations</p>
          <Button variant="gold" className="px-3 py-1.5 text-xs" onClick={() => setStarting(true)}>
            <MessageSquarePlus size={14} /> New
          </Button>
        </div>
        <div className="border-b border-white/10 p-2">
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter people and chats" className="py-2" />
        </div>
        <ul className="min-h-0 flex-1 overflow-y-auto p-2">
          {rooms.length === 0 && !q && <li className="px-3 py-2 text-xs text-white/60">No conversations yet. Pick anyone below to start.</li>}
          {rooms.filter((r) => match(r.title)).map((r) => {
            const other = people.find((p) => p.userId === r.otherUserId);
            return (
              <li key={r.id}>
                <button onClick={() => setActiveId(r.id)} className={cn("flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition hover:bg-white/5", activeId === r.id && "bg-gold-400/15")}>
                  {r.kind === "GROUP" ? (
                    <span className="glass-strong grid size-10 shrink-0 place-items-center rounded-full text-gold-700">
                      <Users size={17} />
                    </span>
                  ) : (
                    <Avatar name={r.title} size={40} src={other?.avatarUrl} />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className={cn("truncate text-sm", r.unread ? "font-bold" : "font-medium")}>{r.title}</span>
                      {r.lastMessage && <span className="ml-auto shrink-0 text-[11px] text-white/50">{time(r.lastMessage.at)}</span>}
                    </span>
                    <span className="flex items-center gap-2">
                      <span className="truncate text-xs text-white/60">{r.lastMessage ? `${r.lastMessage.mine ? "You: " : ""}${r.lastMessage.body}` : r.kind === "GROUP" ? `${r.memberCount} members` : "Say hello"}</span>
                      {r.unread > 0 && <span className="ml-auto grid min-w-5 shrink-0 place-items-center rounded-full bg-gold-400 px-1.5 text-[11px] font-bold text-navy-900">{r.unread}</span>}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
          <li className="px-3 pb-1 pt-4 text-[11px] font-semibold uppercase tracking-wider text-white/55">Everyone at {company} · {people.length}</li>
          {people.filter((p) => match(`${p.name} ${p.jobTitle ?? ""}`)).map((p) => (
            <li key={p.userId}>
              <button onClick={() => void openDirect(p.userId)} className="flex w-full items-center gap-3 rounded-2xl px-3 py-2 text-left transition hover:bg-white/5">
                <Avatar name={p.name} size={34} src={p.avatarUrl} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{p.name}</span>
                  <span className="block truncate text-xs text-white/55">{p.jobTitle ?? p.role.charAt(0) + p.role.slice(1).toLowerCase()}</span>
                </span>
                <MessageSquarePlus size={15} className="shrink-0 text-gold-700" />
              </button>
            </li>
          ))}
          {pending.filter((p) => match(`${p.name} ${p.jobTitle ?? ""}`)).map((p) => (
            <li key={p.employeeId} className="flex items-center gap-3 rounded-2xl px-3 py-2 opacity-60" title="This person has no Opsora login yet. Invite them from Settings → Invitations.">
              <Avatar name={p.name} size={34} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{p.name}</span>
                <span className="block truncate text-xs text-white/55">{p.jobTitle ? `${p.jobTitle} · ` : ""}Not invited yet</span>
              </span>
            </li>
          ))}
        </ul>
        <p className="flex items-center gap-1.5 border-t border-white/10 px-4 py-2.5 text-[11px] text-white/55">
          <ShieldCheck size={12} /> Private to the people in each chat. Ora can&apos;t read chats.
        </p>
      </aside>
      <section className={cn("min-h-0", !activeId && "hidden md:block")}>
        {activeId ? (
          <ThreadView key={activeId} id={activeId} people={people} onBack={() => setActiveId(null)} onChanged={loadRooms} onLeft={() => {
            setActiveId(null);
            void loadRooms();
          }} />
        ) : (
          <div className="grid h-full place-items-center p-6 text-center text-sm text-white/60">Pick a conversation, or start a new one.</div>
        )}
      </section>
      <NewChat
        open={starting}
        people={people}
        onClose={() => setStarting(false)}
        onDirect={openDirect}
        onGroup={async (id) => {
          setStarting(false);
          await loadRooms();
          setActiveId(id);
        }}
      />
    </div>
  );
}

function ThreadView({ id, people, onBack, onChanged, onLeft }: { id: string; people: Person[]; onBack: () => void; onChanged: () => void; onLeft: () => void }) {
  const [thread, setThread] = useState<Thread | null>(null);
  const [error, setError] = useState("");
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [editing, setEditing] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const toast = useToast();
  const confirm = useConfirm();
  const lastAt = thread?.messages.at(-1)?.at ?? null;

  const load = useCallback(
    async (after: string | null) => {
      try {
        const data = await api<Thread>(`/api/v1/chat/rooms/${encodeURIComponent(id)}${after ? `?after=${encodeURIComponent(after)}` : ""}`);
        setThread((prev) => {
          if (!prev || !after) return data;
          const seen = new Set(prev.messages.map((m) => m.id));
          const fresh = data.messages.filter((m) => !seen.has(m.id));
          return { room: data.room, messages: fresh.length ? [...prev.messages, ...fresh] : prev.messages };
        });
        setError("");
        if (data.messages.length) onChanged();
      } catch (e) {
        setError(e instanceof Error ? e.message : "Couldn't load this chat");
      }
    },
    [id, onChanged],
  );

  useEffect(() => {
    // Fetch on mount; state is set after the request resolves.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load(null);
  }, [load]);
  useEffect(() => {
    const t = window.setInterval(() => {
      if (document.visibilityState === "visible") void load(lastAt);
    }, 4_000);
    return () => window.clearInterval(t);
  }, [load, lastAt]);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [thread?.messages.length]);

  const send = async () => {
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    try {
      await api(`/api/v1/chat/rooms/${encodeURIComponent(id)}`, "POST", { body });
      setText("");
      await load(lastAt);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Message not sent", "error");
    } finally {
      setSending(false);
    }
  };
  const leave = async () => {
    if (!(await confirm({ title: "Leave group?", message: "You'll stop getting its messages.", confirmLabel: "Leave", danger: true }))) return;
    try {
      await api(`/api/v1/chat/rooms/${encodeURIComponent(id)}`, "PATCH", { leave: true });
      onLeft();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't leave the group", "error");
    }
  };

  if (error) return <div className="grid h-full place-items-center p-6 text-sm text-white/65">{error}</div>;
  if (!thread) return <div className="skeleton m-4 h-[calc(100%-2rem)] rounded-3xl" />;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex items-center gap-3 border-b border-white/10 px-3 py-2.5">
        <button onClick={onBack} className="rounded-full p-2 hover:bg-white/10 md:hidden" aria-label="Back to conversations">
          <ArrowLeft size={17} />
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{thread.room.title}</p>
          <p className="truncate text-xs text-white/55">{thread.room.kind === "GROUP" ? thread.room.members.map((m) => m.name).join(", ") : (thread.room.members.find((m) => people.some((p) => p.userId === m.userId))?.jobTitle ?? "Direct message")}</p>
        </div>
        {thread.room.kind === "GROUP" && (
          <div className="flex gap-1">
            {thread.room.canManage && (
              <Button variant="ghost" className="px-3 py-1.5 text-xs" onClick={() => setEditing(true)}>
                <Users size={14} /> Members
              </Button>
            )}
            <Button variant="ghost" className="px-3 py-1.5 text-xs" onClick={leave}>
              <LogOut size={14} /> Leave
            </Button>
          </div>
        )}
      </header>
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-3 py-4 sm:px-5">
        {thread.messages.length === 0 && <p className="py-10 text-center text-sm text-white/55">No messages yet.</p>}
        {thread.messages.map((m, i) => {
          const showName = !m.mine && thread.room.kind === "GROUP" && thread.messages[i - 1]?.sender !== m.sender;
          return (
            <div key={m.id} className={cn("flex items-end gap-2", m.mine && "justify-end")}>
              {!m.mine && thread.room.kind === "GROUP" && <Avatar name={m.sender} size={26} src={m.avatarUrl} />}
              <div className={cn("max-w-[78%] rounded-2xl px-3.5 py-2 text-sm", m.mine ? "rounded-br-md bg-navy-700 text-silk" : "glass-strong rounded-bl-md")}>
                {showName && <p className="mb-0.5 text-[11px] font-semibold text-gold-700">{m.sender}</p>}
                <p className="whitespace-pre-wrap break-words">{m.body}</p>
                <p className={cn("mt-0.5 text-right text-[10px]", m.mine ? "text-silk/60" : "text-white/45")}>{time(m.at)}</p>
              </div>
            </div>
          );
        })}
        <div ref={end} />
      </div>
      <form
        className="flex items-end gap-2 border-t border-white/10 p-3"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <Textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void send();
            }
          }}
          maxLength={2000}
          rows={1}
          placeholder="Write a message…"
          className="min-h-11 max-h-32 flex-1 resize-none py-2.5"
        />
        <Button type="submit" variant="gold" disabled={sending || !text.trim()} className="size-11 shrink-0 p-0" aria-label="Send">
          <Send size={16} />
        </Button>
      </form>
      {thread.room.canManage && (
        <GroupMembers
          open={editing}
          roomId={id}
          name={thread.room.title}
          people={people}
          current={thread.room.members.map((m) => m.userId)}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            void load(null);
            onChanged();
          }}
        />
      )}
    </div>
  );
}

function PeoplePicker({ people, selected, onToggle, single }: { people: Person[]; selected: Set<string>; onToggle: (id: string) => void; single?: boolean }) {
  const [q, setQ] = useState("");
  const shown = useMemo(() => people.filter((p) => `${p.name} ${p.jobTitle ?? ""}`.toLowerCase().includes(q.toLowerCase())), [people, q]);
  return (
    <div>
      <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search people" />
      <ul className="mt-2 max-h-64 space-y-1 overflow-y-auto pr-1">
        {shown.length === 0 && <li className="p-3 text-center text-sm text-white/55">Nobody found.</li>}
        {shown.map((p) => (
          <li key={p.userId}>
            <label className={cn("flex cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-sm hover:bg-white/5", selected.has(p.userId) && "bg-gold-400/10")}>
              {!single && <input type="checkbox" checked={selected.has(p.userId)} onChange={() => onToggle(p.userId)} className="size-4 accent-[#FBAE44]" />}
              {single && <input type="radio" name="person" checked={selected.has(p.userId)} onChange={() => onToggle(p.userId)} className="size-4 accent-[#FBAE44]" />}
              <Avatar name={p.name} size={28} src={p.avatarUrl} />
              <span className="min-w-0 flex-1">
                <span className="block truncate">{p.name}</span>
                {p.jobTitle && <span className="block truncate text-xs text-white/55">{p.jobTitle}</span>}
              </span>
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}

function NewChat({ open, people, onClose, onDirect, onGroup }: { open: boolean; people: Person[]; onClose: () => void; onDirect: (id: string) => void; onGroup: (id: string) => void }) {
  const [mode, setMode] = useState<"direct" | "group">("direct");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const toggle = (id: string) => {
    if (mode === "direct") return setSelected(new Set([id]));
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  };
  const start = async () => {
    if (mode === "direct") {
      const [id] = [...selected];
      if (id) onDirect(id);
      return;
    }
    setBusy(true);
    try {
      const r = await api<{ id: string }>("/api/v1/chat/rooms", "POST", { kind: "GROUP", name, memberIds: [...selected] });
      setName("");
      setSelected(new Set());
      onGroup(r.id);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't create the group", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="New conversation">
      <Tabs
        tabs={[
          { id: "direct", label: "One-to-one" },
          { id: "group", label: "Group" },
        ]}
        value={mode}
        onChange={(m) => {
          setMode(m);
          setSelected(new Set());
        }}
        className="mb-4"
      />
      {mode === "group" && (
        <div className="mb-3">
          <Field label="Group name">
            <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="e.g. Lahore branch team" />
          </Field>
        </div>
      )}
      <PeoplePicker people={people} selected={selected} onToggle={toggle} single={mode === "direct"} />
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="gold" onClick={start} disabled={busy || !selected.size || (mode === "group" && name.trim().length < 2)}>
          {mode === "direct" ? "Open chat" : busy ? "Creating…" : `Create group (${selected.size + 1})`}
        </Button>
      </div>
    </Modal>
  );
}

function GroupMembers({ open, roomId, name: initialName, people, current, onClose, onSaved }: { open: boolean; roomId: string; name: string; people: Person[]; current: string[]; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(initialName);
  const [selected, setSelected] = useState(() => new Set(current));
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const toggle = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  };
  const save = async () => {
    setBusy(true);
    try {
      await api(`/api/v1/chat/rooms/${encodeURIComponent(roomId)}`, "PATCH", { name, memberIds: [...selected] });
      toast("Group updated", "success");
      onSaved();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't update the group", "error");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={open} onClose={onClose} title="Group members">
      <div className="mb-3">
        <Field label="Group name">
          <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
        </Field>
      </div>
      <PeoplePicker people={people} selected={selected} onToggle={toggle} />
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="gold" onClick={save} disabled={busy || name.trim().length < 2}>
          Save
        </Button>
      </div>
    </Modal>
  );
}

/* ---------------- owner-only logs ---------------- */

function OwnerLogs() {
  const [rooms, setRooms] = useState<LogRoom[] | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<LogThread | null>(null);
  const [q, setQ] = useState("");
  const toast = useToast();

  useEffect(() => {
    api<LogRoom[]>("/api/v1/chat/logs")
      .then(setRooms)
      .catch((e) => setError(e instanceof Error ? e.message : "Couldn't load conversations"));
  }, []);

  const view = async (id: string) => {
    try {
      setOpen(await api<LogThread>(`/api/v1/chat/logs/${encodeURIComponent(id)}`));
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't open the conversation", "error");
    }
  };

  if (error) return <Empty text={error} />;
  if (!rooms) return <div className="skeleton h-64 rounded-[var(--radius-glass)]" />;
  const shown = rooms.filter((r) => `${r.title} ${r.members.join(" ")}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <div className="glass rounded-[var(--radius-glass)] p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <p className="flex items-center gap-2 text-sm text-white/70">
          <ShieldCheck size={15} className="text-gold-700" /> Only you, as owner, can see this. Every conversation you open is recorded in the audit log.
        </p>
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name" className="ml-auto max-w-60" />
      </div>
      {shown.length === 0 ? (
        <Empty text="No conversations yet." />
      ) : (
        <ul className="divide-y divide-white/10">
          {shown.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-3 py-3">
              <Badge tone={r.kind === "GROUP" ? "gold" : "navy"}>{r.kind === "GROUP" ? "Group" : "Direct"}</Badge>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{r.title}</p>
                <p className="truncate text-xs text-white/55">
                  {r.members.length} people · {r.messages} messages · last {time(r.lastMessageAt)}
                </p>
              </div>
              <Button variant="glass" className="px-3 py-1.5 text-xs" onClick={() => view(r.id)}>
                <Eye size={14} /> View
              </Button>
            </li>
          ))}
        </ul>
      )}
      <Modal open={!!open} onClose={() => setOpen(null)} title={open ? `${open.room.title} · read-only` : ""} wide>
        <div className="max-h-[60dvh] space-y-2 overflow-y-auto pr-1">
          {open?.messages.length === 0 && <p className="text-sm text-white/60">No messages.</p>}
          {open?.messages.map((m) => (
            <div key={m.id} className="glass-inset rounded-xl px-3 py-2 text-sm">
              <p className="text-[11px] text-white/55">
                <b className="text-white/80">{m.sender}</b> · {time(m.at)}
              </p>
              <p className="whitespace-pre-wrap break-words">{m.body}</p>
            </div>
          ))}
        </div>
      </Modal>
    </div>
  );
}
