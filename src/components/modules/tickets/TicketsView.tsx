"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { MessageSquare, Plus, Search, Sparkles } from "lucide-react";
import { Avatar, Empty, Field, Input, Modal, Progress, Select, Tabs, Textarea, useToast } from "@/components/ui/kit";
import { Badge, Button } from "@/components/ui/primitives";
import { askOra } from "@/lib/ask-ora";
import { cn } from "@/lib/utils";
import { useFeatureFlags } from "@/components/layout/FeatureFlags";

type Status = "OPEN" | "IN_PROGRESS" | "ON_HOLD" | "RESOLVED" | "CLOSED";
type Priority = "LOW" | "MEDIUM" | "HIGH" | "URGENT";
type Person = { userId: string; name: string; role: string; jobTitle: string | null; avatarUrl: string | null };
type Pending = { employeeId: string; name: string; jobTitle: string | null };
type Ticket = {
  id: string;
  number: number;
  title: string;
  description: string;
  category: string;
  status: Status;
  priority: Priority;
  createdById: string | null;
  createdBy: string;
  assigneeId: string | null;
  assignee: string | null;
  dueDate: string | null;
  createdAt: string;
  updatedAt: string;
  comments: number;
  task: { id: string; title: string; boardId: string; progress: number | null } | null;
  progress: number;
  progressNote: string;
  can: { status: boolean; assign: boolean; edit: boolean };
};
type Detail = Ticket & { thread: { id: string; body: string; author: string; mine: boolean; at: string }[] };

const CATEGORIES = ["General", "IT", "HR", "Operations", "Facilities", "Finance", "Other"] as const;
const STATUSES: { id: Status; label: string }[] = [
  { id: "OPEN", label: "Open" },
  { id: "IN_PROGRESS", label: "In progress" },
  { id: "ON_HOLD", label: "On hold" },
  { id: "RESOLVED", label: "Resolved" },
  { id: "CLOSED", label: "Closed" },
];
const statusTone: Record<Status, "navy" | "gold" | "green" | "red"> = { OPEN: "gold", IN_PROGRESS: "navy", ON_HOLD: "red", RESOLVED: "green", CLOSED: "green" };
const priorityTone: Record<Priority, "navy" | "gold" | "red"> = { LOW: "navy", MEDIUM: "navy", HIGH: "gold", URGENT: "red" };
const label = (p: string) => p.charAt(0) + p.slice(1).toLowerCase().replace("_", " ");
const date = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const stamp = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

async function api<T = unknown>(url: string, method = "GET", body?: unknown): Promise<T> {
  const r = await fetch(url, { method, cache: "no-store", headers: body ? { "content-type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error ?? "Something went wrong");
  return data as T;
}

type Filter = "mine" | "raised" | "open" | "all";

export function TicketsView({ tickets: initial, people, pending, cards, me, isManager, initialTicketId }: { tickets: Ticket[]; people: Person[]; pending: Pending[]; cards: { id: string; label: string }[]; me: string; isManager: boolean; initialTicketId: string | null }) {
  const [tickets, setTickets] = useState(initial);
  const [filter, setFilter] = useState<Filter>("mine");
  const [q, setQ] = useState("");
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState<string | null>(initialTicketId);
  const { isOn } = useFeatureFlags();

  const reload = useCallback(async () => {
    try {
      setTickets(await api<Ticket[]>("/api/v1/tickets"));
    } catch {
      /* keep the list */
    }
  }, []);
  useEffect(() => {
    const t = window.setInterval(() => {
      if (document.visibilityState === "visible" && !document.body.classList.contains("opsora-modal-open")) void reload();
    }, 20_000);
    return () => window.clearInterval(t);
  }, [reload]);

  const counts = useMemo(
    () => ({
      mine: tickets.filter((t) => t.assigneeId === me && t.status !== "CLOSED").length,
      raised: tickets.filter((t) => t.createdById === me).length,
      open: tickets.filter((t) => t.status !== "CLOSED" && t.status !== "RESOLVED").length,
      all: tickets.length,
    }),
    [tickets, me],
  );
  const shown = tickets.filter((t) => {
    if (filter === "mine" && !(t.assigneeId === me && t.status !== "CLOSED")) return false;
    if (filter === "raised" && t.createdById !== me) return false;
    if (filter === "open" && (t.status === "CLOSED" || t.status === "RESOLVED")) return false;
    return `#${t.number} ${t.title} ${t.category} ${t.assignee ?? ""} ${t.createdBy}`.toLowerCase().includes(q.toLowerCase());
  });
  const openCount = tickets.filter((t) => t.status !== "CLOSED");
  const avg = openCount.length ? Math.round(openCount.reduce((a, t) => a + t.progress, 0) / openCount.length) : 0;

  const setOpen = (id: string | null) => {
    setOpenId(id);
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("ticket", id);
    else url.searchParams.delete("ticket");
    window.history.replaceState(null, "", url);
  };

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-4">
        {[
          { k: "Assigned to you", v: counts.mine },
          { k: "Open in your view", v: counts.open },
          { k: "Raised by you", v: counts.raised },
          { k: "Average progress (open)", v: `${avg}%` },
        ].map((s, i) => (
          <div key={s.k} className="glass rounded-3xl p-4 animate-reveal" style={{ animationDelay: `${i * 50}ms` }}>
            <p className="text-xs text-white/65">{s.k}</p>
            <p className="mt-1 font-display text-2xl font-bold">{s.v}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Tabs
          tabs={[
            { id: "mine", label: "Assigned to me", count: counts.mine },
            { id: "raised", label: "Raised by me", count: counts.raised },
            { id: "open", label: "Open", count: counts.open },
            { id: "all", label: isManager ? "All I can see" : "All mine", count: counts.all },
          ]}
          value={filter}
          onChange={setFilter}
        />
        <div className="relative ml-auto w-full sm:w-60">
          <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-white/50" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search tickets" className="pl-9" />
        </div>
        {isOn("ora") && (
          <Button variant="glass" onClick={() => askOra("Summarise my tickets: what's open, how far along each one is, and what needs attention first.")}>
            <Sparkles size={16} className="text-gold-700" /> Ask Ora
          </Button>
        )}
        <Button variant="gold" onClick={() => setCreating(true)}>
          <Plus size={16} /> New ticket
        </Button>
      </div>

      {shown.length === 0 ? (
        <Empty text={tickets.length ? "No tickets match this view." : "No tickets yet. Raise one when something needs doing."} />
      ) : (
        <ul className="space-y-2.5">
          {shown.map((t, i) => (
            <li key={t.id}>
              <button onClick={() => setOpen(t.id)} className="glass flex w-full flex-col gap-3 rounded-3xl p-4 text-left transition hover:-translate-y-px hover:shadow-[0_18px_40px_-22px_rgba(40,36,95,0.45)] sm:flex-row sm:items-center animate-reveal" style={{ animationDelay: `${Math.min(i, 10) * 30}ms` }}>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-gold-700">#{t.number}</span>
                    <span className="truncate font-semibold">{t.title}</span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-white/60">
                    <Badge tone={statusTone[t.status]}>{label(t.status)}</Badge>
                    <Badge tone={priorityTone[t.priority]}>{label(t.priority)}</Badge>
                    <span className="glass-inset rounded-full px-2 py-0.5">{t.category}</span>
                    <span>
                      by {t.createdBy} · {date(t.createdAt)}
                    </span>
                    {t.comments > 0 && (
                      <span className="inline-flex items-center gap-0.5">
                        <MessageSquare size={11} /> {t.comments}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-3 sm:w-72">
                  {t.assignee ? <Avatar name={t.assignee} size={28} src={people.find((p) => p.userId === t.assigneeId)?.avatarUrl} /> : <span className="glass-inset rounded-full px-2 py-1 text-[11px]">Unassigned</span>}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between text-[11px] text-white/60">
                      <span className="truncate">{t.assignee ?? "Needs an owner"}</span>
                      <span className="font-semibold text-gold-700">{t.progress}%</span>
                    </div>
                    <Progress value={t.progress} className="mt-1 h-1.5" />
                  </div>
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}

      <NewTicket
        open={creating}
        people={people}
        pending={pending}
        cards={cards}
        onClose={() => setCreating(false)}
        onCreated={async (id) => {
          setCreating(false);
          await reload();
          setOpen(id);
        }}
      />
      {openId && <TicketDetail key={openId} id={openId} people={people} pending={pending} cards={cards} onClose={() => setOpen(null)} onChanged={reload} />}
    </div>
  );
}

function NewTicket({ open, people, pending, cards, onClose, onCreated }: { open: boolean; people: Person[]; pending: Pending[]; cards: { id: string; label: string }[]; onClose: () => void; onCreated: (id: string) => void }) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>("General");
  const [priority, setPriority] = useState<Priority>("MEDIUM");
  const [assigneeId, setAssigneeId] = useState("");
  const [taskCardId, setTaskCardId] = useState("");
  const [due, setDue] = useState("");
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const create = async () => {
    setBusy(true);
    try {
      const r = await api<{ id: string; number: number }>("/api/v1/tickets", "POST", {
        title,
        description,
        category,
        priority,
        assigneeId: assigneeId || null,
        taskCardId: taskCardId || null,
        dueDate: due ? new Date(`${due}T23:59:00+05:00`).toISOString() : null,
      });
      toast(`Ticket #${r.number} raised${assigneeId ? " and the owner was notified" : ""}`, "success");
      setTitle("");
      setDescription("");
      setAssigneeId("");
      setTaskCardId("");
      setDue("");
      onCreated(r.id);
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't raise the ticket", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Raise a ticket" wide>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Field label="Title">
            <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} placeholder="Short summary of the problem or request" />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field label="Details">
            <Textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={4000} placeholder="What happened, where, and what you need" />
          </Field>
        </div>
        <Field label="Category">
          <Select value={category} onChange={(e) => setCategory(e.target.value as (typeof CATEGORIES)[number])}>
            {CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
        </Field>
        <Field label="Priority">
          <Select value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
            {(["LOW", "MEDIUM", "HIGH", "URGENT"] as const).map((p) => (
              <option key={p} value={p}>
                {label(p)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Who should handle it" hint="They get a notification.">
          <Select value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)}>
            <option value="">Leave for a manager to assign</option>
            <PeopleOptions people={people} pending={pending} />
          </Select>
        </Field>
        <Field label="Due date">
          <Input type="date" value={due} onChange={(e) => setDue(e.target.value)} />
        </Field>
        {cards.length > 0 && (
          <div className="sm:col-span-2">
            <Field label="Linked task (optional)" hint="Progress follows the task while the ticket is in progress.">
              <Select value={taskCardId} onChange={(e) => setTaskCardId(e.target.value)}>
                <option value="">No linked task</option>
                {cards.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        )}
      </div>
      <div className="mt-6 flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="gold" onClick={create} disabled={busy || title.trim().length < 3 || description.trim().length < 3}>
          {busy ? "Raising…" : "Raise ticket"}
        </Button>
      </div>
    </Modal>
  );
}

function TicketDetail({ id, people, pending, cards, onClose, onChanged }: { id: string; people: Person[]; pending: Pending[]; cards: { id: string; label: string }[]; onClose: () => void; onChanged: () => void }) {
  const [t, setT] = useState<Detail | null>(null);
  const [error, setError] = useState("");
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const { isOn } = useFeatureFlags();

  const load = useCallback(async () => {
    try {
      setT(await api<Detail>(`/api/v1/tickets/${encodeURIComponent(id)}`));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't load the ticket");
    }
  }, [id]);
  useEffect(() => {
    // Fetch on mount; state is set after the request resolves.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const patch = async (body: Record<string, unknown>, done: string) => {
    setBusy(true);
    try {
      await api(`/api/v1/tickets/${encodeURIComponent(id)}`, "PATCH", body);
      toast(done, "success");
      await load();
      onChanged();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't update the ticket", "error");
    } finally {
      setBusy(false);
    }
  };
  const send = async () => {
    if (!comment.trim()) return;
    setBusy(true);
    try {
      await api(`/api/v1/tickets/${encodeURIComponent(id)}/comments`, "POST", { body: comment });
      setComment("");
      await load();
      onChanged();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Comment not added", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open onClose={onClose} title={t ? `#${t.number} · ${t.title}` : "Ticket"} wide>
      {error ? (
        <Empty text={error} />
      ) : !t ? (
        <div className="skeleton h-64 rounded-2xl" />
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Badge tone={statusTone[t.status]}>{label(t.status)}</Badge>
            <Badge tone={priorityTone[t.priority]}>{label(t.priority)}</Badge>
            <span className="glass-inset rounded-full px-2 py-0.5">{t.category}</span>
            <span className="text-white/60">
              Raised by {t.createdBy} · {stamp(t.createdAt)}
            </span>
            {t.dueDate && <span className="text-white/60">· due {date(t.dueDate)}</span>}
          </div>
          <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{t.description}</p>

          <div className="glass-inset rounded-2xl p-4">
            <div className="flex items-center justify-between gap-3">
              <p className="flex items-center gap-1.5 text-sm font-semibold">
                <Sparkles size={14} className="text-gold-700" /> Progress
              </p>
              <span className="font-display text-xl font-bold text-gold-700">{t.progress}%</span>
            </div>
            <Progress value={t.progress} className="mt-2" />
            <p className="mt-2 text-xs text-white/60">{t.progressNote} Calculated by Ora from the ticket&apos;s status{t.task ? " and its linked task" : ""}.</p>
            {isOn("ora") && (
              <button className="mt-2 text-xs font-semibold text-gold-700 hover:underline" onClick={() => askOra(`What's the progress on ticket #${t.number}, and what should happen next?`)}>
                Ask Ora about this ticket →
              </button>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Status">
              <Select value={t.status} disabled={!t.can.status || busy} onChange={(e) => patch({ status: e.target.value }, "Status updated")}>
                {STATUSES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Owner">
              <Select value={t.assigneeId ?? ""} disabled={!t.can.assign || busy} onChange={(e) => patch({ assigneeId: e.target.value || null }, e.target.value ? "Owner assigned and notified" : "Owner removed")}>
                <option value="">Unassigned</option>
                <PeopleOptions people={people} pending={pending} />
              </Select>
            </Field>
            {t.can.edit && cards.length > 0 && (
              <div className="sm:col-span-2">
                <Field label="Linked task">
                  <Select value={t.task?.id ?? ""} disabled={busy} onChange={(e) => patch({ taskCardId: e.target.value || null }, "Linked task updated")}>
                    <option value="">No linked task</option>
                    {t.task && !cards.some((c) => c.id === t.task?.id) && <option value={t.task.id}>{t.task.title}</option>}
                    {cards.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
            )}
          </div>

          <div>
            <p className="mb-2 text-sm font-semibold">Comments</p>
            <ul className="max-h-64 space-y-2 overflow-y-auto pr-1">
              {t.thread.length === 0 && <li className="text-sm text-white/55">No comments yet.</li>}
              {t.thread.map((c) => (
                <li key={c.id} className={cn("rounded-2xl px-3.5 py-2 text-sm", c.mine ? "ml-8 bg-navy-700 text-silk" : "glass-inset mr-8")}>
                  <p className={cn("text-[11px]", c.mine ? "text-silk/65" : "text-white/55")}>
                    <b>{c.mine ? "You" : c.author}</b> · {stamp(c.at)}
                  </p>
                  <p className="whitespace-pre-wrap break-words">{c.body}</p>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex items-end gap-2">
              <Textarea value={comment} onChange={(e) => setComment(e.target.value)} maxLength={2000} placeholder="Add an update or question" className="min-h-11 flex-1" rows={2} />
              <Button variant="gold" onClick={send} disabled={busy || !comment.trim()}>
                Send
              </Button>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}

/** Everyone in the company: people with a login can be picked, the rest are shown but disabled. */
function PeopleOptions({ people, pending }: { people: Person[]; pending: Pending[] }) {
  return (
    <>
      <optgroup label={`Everyone with a login (${people.length})`}>
        {people.map((p) => (
          <option key={p.userId} value={p.userId}>
            {p.name}
            {p.jobTitle ? ` · ${p.jobTitle}` : ""}
          </option>
        ))}
      </optgroup>
      {pending.length > 0 && (
        <optgroup label="Not invited yet (can't be assigned)">
          {pending.map((p) => (
            <option key={p.employeeId} value="" disabled>
              {p.name}
              {p.jobTitle ? ` · ${p.jobTitle}` : ""}
            </option>
          ))}
        </optgroup>
      )}
    </>
  );
}
