"use client";

import { useCallback, useEffect, useMemo, useState, type DragEvent } from "react";
import { ArrowLeft, CalendarDays, CheckSquare, Plus, Sparkles, Trash2, Users } from "lucide-react";
import { GlassCard } from "@/components/ui/GlassCard";
import { Avatar, Empty, Field, Input, Modal, Progress, Select, Textarea, useConfirm, useToast } from "@/components/ui/kit";
import { Badge, Button } from "@/components/ui/primitives";
import { askOra } from "@/lib/ask-ora";
import { cn } from "@/lib/utils";
import { useFeatureFlags } from "@/components/layout/FeatureFlags";

type Status = "BACKLOG" | "TODO" | "IN_PROGRESS" | "REVIEW" | "DONE";
type Priority = "LOW" | "MEDIUM" | "HIGH" | "URGENT";
type Person = { userId: string; name: string; role: string; jobTitle: string | null; avatarUrl: string | null };
type BoardItem = { id: string; name: string; description: string | null; members: number; cards: number; progress: number; byStatus: Record<Status, number>; overdue: number; canManage: boolean };
type Card = { id: string; title: string; description: string | null; status: Status; priority: Priority; assigneeId: string | null; assigneeName: string | null; dueDate: string | null; checklist: { text: string; done: boolean }[]; progress: number; tickets: number; canDelete: boolean };
type Summary = {
  progress: number;
  total: number;
  byStatus: Record<Status, number>;
  overdue: number;
  unassigned: number;
  workingOn: { who: string; title: string; status: Status; progress: number }[];
  startNext: { title: string; priority: Priority; who: string | null; due: string | null }[];
  explanation: string;
};
type Board = { id: string; name: string; description: string | null; canManage: boolean; canEdit: boolean; members: Person[]; cards: Card[]; summary: Summary };

const columns: { id: Status; label: string; hint: string }[] = [
  { id: "BACKLOG", label: "Backlog", hint: "Ideas and later" },
  { id: "TODO", label: "To do", hint: "Ready to start" },
  { id: "IN_PROGRESS", label: "In progress", hint: "Being worked on" },
  { id: "REVIEW", label: "Review", hint: "Waiting for a check" },
  { id: "DONE", label: "Done", hint: "Finished" },
];
const priorityTone: Record<Priority, "navy" | "gold" | "red"> = { LOW: "navy", MEDIUM: "navy", HIGH: "gold", URGENT: "red" };
const label = (p: string) => p.charAt(0) + p.slice(1).toLowerCase().replace("_", " ");
const shortDate = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

async function api<T = unknown>(url: string, method = "GET", body?: unknown): Promise<T> {
  const r = await fetch(url, { method, cache: "no-store", headers: body ? { "content-type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error ?? "Something went wrong");
  return data as T;
}

export function TasksView({ boards: initialBoards, people, canCreate, me, initialBoardId }: { boards: BoardItem[]; people: Person[]; canCreate: boolean; me: string; initialBoardId: string | null }) {
  const [boards, setBoards] = useState(initialBoards);
  const [openId, setOpenId] = useState<string | null>(initialBoardId);
  const [creating, setCreating] = useState(false);
  const toast = useToast();

  const refreshBoards = useCallback(async () => {
    try {
      setBoards(await api<BoardItem[]>("/api/v1/tasks/boards"));
    } catch {
      /* keep what we have */
    }
  }, []);

  const open = (id: string | null) => {
    setOpenId(id);
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("board", id);
    else url.searchParams.delete("board");
    window.history.replaceState(null, "", url);
    if (!id) void refreshBoards();
  };

  if (openId) return <BoardView id={openId} people={people} me={me} onBack={() => open(null)} />;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-white/70">{boards.length ? `${boards.length} board${boards.length === 1 ? "" : "s"} you can see` : "No boards yet"}</p>
        {canCreate && (
          <Button variant="gold" onClick={() => setCreating(true)}>
            <Plus size={16} /> New board
          </Button>
        )}
      </div>
      {boards.length === 0 ? (
        <Empty text={canCreate ? "Create your first board, add your team, and start adding cards." : "You haven't been added to a board yet. Ask your manager to add you."} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {boards.map((b, i) => (
            <button key={b.id} onClick={() => open(b.id)} className="glass group rounded-[var(--radius-glass)] p-5 text-left transition hover:-translate-y-0.5 hover:shadow-[0_24px_50px_-24px_rgba(40,36,95,0.4)] animate-reveal" style={{ animationDelay: `${i * 50}ms` }}>
              <div className="flex items-start justify-between gap-3">
                <h3 className="font-semibold">{b.name}</h3>
                <span className="font-display text-2xl font-bold text-gold-700">{b.progress}%</span>
              </div>
              {b.description && <p className="mt-1 line-clamp-2 text-sm text-white/65">{b.description}</p>}
              <Progress value={b.progress} className="mt-4" />
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-white/65">
                <span>{b.cards} cards</span>
                <span>{b.byStatus.IN_PROGRESS + b.byStatus.REVIEW} in progress</span>
                <span>{b.byStatus.DONE} done</span>
                {b.overdue > 0 && <span className="font-semibold text-red-300">{b.overdue} overdue</span>}
                <span className="inline-flex items-center gap-1">
                  <Users size={12} /> {b.members}
                </span>
              </div>
            </button>
          ))}
        </div>
      )}
      <BoardForm
        open={creating}
        people={people}
        me={me}
        onClose={() => setCreating(false)}
        onSaved={async (id) => {
          setCreating(false);
          toast("Board created", "success");
          await refreshBoards();
          open(id);
        }}
      />
    </div>
  );
}

/* ---------------- one board ---------------- */

function BoardView({ id, people, me, onBack }: { id: string; people: Person[]; me: string; onBack: () => void }) {
  const [board, setBoard] = useState<Board | null>(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<Card | "new" | null>(null);
  const [newStatus, setNewStatus] = useState<Status>("TODO");
  const [members, setMembers] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const [overCol, setOverCol] = useState<Status | null>(null);
  const toast = useToast();
  const { isOn } = useFeatureFlags();

  const load = useCallback(async () => {
    try {
      setBoard(await api<Board>(`/api/v1/tasks/boards/${encodeURIComponent(id)}`));
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't load this board");
    }
  }, [id]);

  useEffect(() => {
    // Fetch on mount; state is set after the request resolves.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    // Quietly pick up teammates' moves while the board is open.
    const t = window.setInterval(() => {
      if (document.visibilityState === "visible" && !document.body.classList.contains("opsora-modal-open")) void load();
    }, 15_000);
    return () => window.clearInterval(t);
  }, [load]);

  const move = async (cardId: string, status: Status, beforeId: string | null = null) => {
    if (!board) return;
    const card = board.cards.find((c) => c.id === cardId);
    if (!card || (card.status === status && !beforeId)) return;
    // Show the move straight away; the server's numbers replace it a moment later.
    setBoard({ ...board, cards: board.cards.map((c) => (c.id === cardId ? { ...c, status } : c)) });
    try {
      await api(`/api/v1/tasks/cards/${cardId}`, "PATCH", { status, beforeId });
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't move the card", "error");
    }
    void load();
  };

  if (error) {
    return (
      <div className="space-y-4">
        <Button variant="ghost" onClick={onBack}>
          <ArrowLeft size={16} /> All boards
        </Button>
        <Empty text={error} />
      </div>
    );
  }
  if (!board) return <div className="skeleton h-96 rounded-[var(--radius-glass)]" />;

  const s = board.summary;
  const onDrop = (e: DragEvent, status: Status) => {
    e.preventDefault();
    setOverCol(null);
    const cardId = e.dataTransfer.getData("text/plain") || dragId;
    if (cardId) void move(cardId, status);
    setDragId(null);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="ghost" onClick={onBack} className="-ml-2">
          <ArrowLeft size={16} /> All boards
        </Button>
        <div className="ml-auto flex flex-wrap gap-2">
          {isOn("ora") && (
            <Button variant="glass" onClick={() => askOra(`Give me the progress of the "${board.name}" task board: who is working on what, what's left, and what we should start next.`)}>
              <Sparkles size={16} className="text-gold-700" /> Ask Ora
            </Button>
          )}
          {board.canManage && (
            <Button variant="glass" onClick={() => setMembers(true)}>
              <Users size={16} /> Members ({board.members.length})
            </Button>
          )}
          {board.canEdit && (
            <Button
              variant="gold"
              onClick={() => {
                setNewStatus("TODO");
                setEditing("new");
              }}
            >
              <Plus size={16} /> Add card
            </Button>
          )}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr_1fr]">
        <GlassCard title={board.name} icon={<Sparkles size={16} />} action={<Badge tone="gold">Calculated by Ora</Badge>}>
          <div className="flex items-end gap-3">
            <span className="font-display text-4xl font-bold text-gold-700">{s.progress}%</span>
            <span className="pb-1.5 text-sm text-white/65">complete</span>
          </div>
          <Progress value={s.progress} className="mt-3" />
          <p className="mt-3 text-xs leading-relaxed text-white/65">{s.explanation}</p>
          <div className="mt-3 flex flex-wrap gap-2 text-xs">
            {columns.map((c) => (
              <span key={c.id} className="glass-inset rounded-full px-2.5 py-1">
                {c.label} <b>{s.byStatus[c.id]}</b>
              </span>
            ))}
            {s.unassigned > 0 && <span className="rounded-full bg-gold-400/15 px-2.5 py-1 text-gold-700">Unassigned {s.unassigned}</span>}
            {s.overdue > 0 && <span className="rounded-full bg-red-400/15 px-2.5 py-1 text-red-300">Overdue {s.overdue}</span>}
          </div>
        </GlassCard>
        <GlassCard title="Working on now" delay={60}>
          {s.workingOn.length === 0 ? (
            <p className="text-sm text-white/65">Nobody has a card in progress.</p>
          ) : (
            <ul className="space-y-2.5">
              {s.workingOn.slice(0, 6).map((w, i) => (
                <li key={i} className="flex items-center gap-2.5 text-sm">
                  <Avatar name={w.who} size={26} src={board.members.find((m) => m.name === w.who)?.avatarUrl} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{w.title}</p>
                    <p className="text-xs text-white/60">
                      {w.who} · {label(w.status)}
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-gold-700">{w.progress}%</span>
                </li>
              ))}
            </ul>
          )}
        </GlassCard>
        <GlassCard title="Start next" delay={120}>
          {s.startNext.length === 0 ? (
            <p className="text-sm text-white/65">Nothing waiting. Add a card to plan the next piece of work.</p>
          ) : (
            <ol className="space-y-2.5">
              {s.startNext.map((n, i) => (
                <li key={i} className="flex items-center gap-2.5 text-sm">
                  <span className="glass-inset grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold">{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{n.title}</p>
                    <p className="text-xs text-white/60">
                      {n.who ?? "Unassigned"}
                      {n.due ? ` · due ${shortDate(n.due)}` : ""}
                    </p>
                  </div>
                  <Badge tone={priorityTone[n.priority]}>{label(n.priority)}</Badge>
                </li>
              ))}
            </ol>
          )}
        </GlassCard>
      </div>

      <div className="-mx-3 overflow-x-auto px-3 pb-2 sm:-mx-5 sm:px-5 lg:mx-0 lg:px-0">
        <div className="grid min-w-max grid-flow-col auto-cols-[minmax(260px,82vw)] gap-3 sm:auto-cols-[280px] xl:min-w-0 xl:grid-flow-row xl:grid-cols-5 xl:auto-cols-auto">
          {columns.map((col) => {
            const cards = board.cards.filter((c) => c.status === col.id);
            return (
              <section
                key={col.id}
                onDragOver={(e) => {
                  if (!board.canEdit) return;
                  e.preventDefault();
                  setOverCol(col.id);
                }}
                onDragLeave={() => setOverCol((c) => (c === col.id ? null : c))}
                onDrop={(e) => onDrop(e, col.id)}
                className={cn("glass flex min-h-64 flex-col rounded-[var(--radius-glass)] p-3 transition", overCol === col.id && "ring-2 ring-gold-400")}
                aria-label={col.label}
              >
                <header className="mb-3 flex items-center justify-between px-1">
                  <div>
                    <h3 className="text-sm font-semibold">{col.label}</h3>
                    <p className="text-[11px] text-white/55">{col.hint}</p>
                  </div>
                  <span className="glass-inset rounded-full px-2 py-0.5 text-xs font-semibold">{cards.length}</span>
                </header>
                <div className="flex flex-1 flex-col gap-2.5">
                  {cards.map((c) => (
                    <article
                      key={c.id}
                      draggable={board.canEdit}
                      onDragStart={(e) => {
                        e.dataTransfer.setData("text/plain", c.id);
                        setDragId(c.id);
                      }}
                      onDragEnd={() => setDragId(null)}
                      className={cn("glass-strong cursor-pointer rounded-2xl p-3 text-sm transition hover:border-gold-500/60", dragId === c.id && "opacity-50")}
                      onClick={() => setEditing(c)}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-medium leading-snug">{c.title}</p>
                        <Badge tone={priorityTone[c.priority]}>{label(c.priority)}</Badge>
                      </div>
                      <div className="mt-2.5 flex items-center gap-2">
                        <Progress value={c.progress} className="h-1.5" />
                        <span className="text-[11px] font-semibold text-gold-700">{c.progress}%</span>
                      </div>
                      <div className="mt-2.5 flex items-center gap-2 text-[11px] text-white/60">
                        {c.assigneeName ? <Avatar name={c.assigneeName} size={20} src={board.members.find((m) => m.userId === c.assigneeId)?.avatarUrl} /> : <span className="glass-inset rounded-full px-2 py-0.5">Unassigned</span>}
                        {c.assigneeName && <span className="truncate">{c.assigneeName}</span>}
                        <span className="ml-auto flex items-center gap-2">
                          {c.checklist.length > 0 && (
                            <span className="inline-flex items-center gap-0.5">
                              <CheckSquare size={11} /> {c.checklist.filter((i) => i.done).length}/{c.checklist.length}
                            </span>
                          )}
                          {c.dueDate && (
                            <span className={cn("inline-flex items-center gap-0.5", c.status !== "DONE" && new Date(c.dueDate) < new Date() && "font-semibold text-red-300")}>
                              <CalendarDays size={11} /> {shortDate(c.dueDate)}
                            </span>
                          )}
                        </span>
                      </div>
                      {/* Mobile and keyboard: move without dragging. */}
                      {board.canEdit && (
                        <select
                          aria-label="Move card"
                          value={c.status}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => void move(c.id, e.target.value as Status)}
                          className="mt-2.5 w-full rounded-full border border-white/15 bg-silk/70 px-3 py-1 text-xs xl:hidden"
                        >
                          {columns.map((o) => (
                            <option key={o.id} value={o.id}>
                              Move to: {o.label}
                            </option>
                          ))}
                        </select>
                      )}
                    </article>
                  ))}
                  {board.canEdit && (
                    <button
                      onClick={() => {
                        setNewStatus(col.id);
                        setEditing("new");
                      }}
                      className="mt-auto rounded-2xl border border-dashed border-white/20 px-3 py-2 text-xs font-semibold text-white/60 transition hover:border-gold-500/60 hover:text-white"
                    >
                      <Plus size={12} className="mr-1 inline" /> Add a card
                    </button>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      </div>

      <CardForm
        key={editing === "new" ? `new-${newStatus}` : (editing?.id ?? "none")}
        open={editing !== null}
        card={editing === "new" ? null : editing}
        status={newStatus}
        board={board}
        readOnly={!board.canEdit}
        onClose={() => setEditing(null)}
        onSaved={() => {
          setEditing(null);
          void load();
        }}
      />
      {board.canManage && (
        <BoardForm
          key={members ? "open" : "closed"}
          open={members}
          people={people}
          me={me}
          board={board}
          onClose={() => setMembers(false)}
          onSaved={() => {
            setMembers(false);
            toast("Board updated", "success");
            void load();
          }}
          onArchived={onBack}
        />
      )}
    </div>
  );
}

/* ---------------- forms ---------------- */

function CardForm({ open, card, status, board, readOnly, onClose, onSaved }: { open: boolean; card: Card | null; status: Status; board: Board; readOnly: boolean; onClose: () => void; onSaved: () => void }) {
  const [title, setTitle] = useState(card?.title ?? "");
  const [description, setDescription] = useState(card?.description ?? "");
  const [st, setSt] = useState<Status>(card?.status ?? status);
  const [priority, setPriority] = useState<Priority>(card?.priority ?? "MEDIUM");
  const [assigneeId, setAssigneeId] = useState(card?.assigneeId ?? "");
  const [due, setDue] = useState(card?.dueDate ? card.dueDate.slice(0, 10) : "");
  const [checklist, setChecklist] = useState(card?.checklist ?? []);
  const [item, setItem] = useState("");
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const confirm = useConfirm();

  const done = checklist.filter((i) => i.done).length;
  const save = async () => {
    setBusy(true);
    const body = { title, description: description || null, status: st, priority, assigneeId: assigneeId || null, dueDate: due ? new Date(`${due}T23:59:00+05:00`).toISOString() : null, checklist };
    try {
      if (card) await api(`/api/v1/tasks/cards/${card.id}`, "PATCH", body);
      else await api("/api/v1/tasks/cards", "POST", { ...body, boardId: board.id, description: description || undefined });
      toast(card ? "Card saved" : "Card added", "success");
      onSaved();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't save the card", "error");
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!card || !(await confirm({ title: "Delete card?", message: `"${card.title}" will be removed from the board.`, confirmLabel: "Delete", danger: true }))) return;
    try {
      await api(`/api/v1/tasks/cards/${card.id}`, "DELETE");
      toast("Card deleted", "success");
      onSaved();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't delete the card", "error");
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={card ? (readOnly ? card.title : "Edit card") : "New card"} wide>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Field label="Title">
            <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} disabled={readOnly} placeholder="What needs doing?" />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field label="Details">
            <Textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={4000} disabled={readOnly} placeholder="Anything the person picking this up should know" />
          </Field>
        </div>
        <Field label="Status">
          <Select value={st} onChange={(e) => setSt(e.target.value as Status)} disabled={readOnly}>
            {columns.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Priority">
          <Select value={priority} onChange={(e) => setPriority(e.target.value as Priority)} disabled={readOnly}>
            {(["LOW", "MEDIUM", "HIGH", "URGENT"] as const).map((p) => (
              <option key={p} value={p}>
                {label(p)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Assigned to">
          <Select value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)} disabled={readOnly}>
            <option value="">Nobody yet</option>
            {board.members.map((m) => (
              <option key={m.userId} value={m.userId}>
                {m.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Due date">
          <Input type="date" value={due} onChange={(e) => setDue(e.target.value)} disabled={readOnly} />
        </Field>
        <div className="sm:col-span-2">
          <Field label={`Checklist${checklist.length ? ` · ${done}/${checklist.length}` : ""}`} hint="Ticking items moves the card's progress while it's in progress.">
            <ul className="space-y-1.5">
              {checklist.map((c, i) => (
                <li key={i} className="glass-inset flex items-center gap-2 rounded-xl px-3 py-1.5 text-sm">
                  <input type="checkbox" checked={c.done} disabled={readOnly} onChange={() => setChecklist(checklist.map((x, j) => (j === i ? { ...x, done: !x.done } : x)))} className="size-4 accent-[#FBAE44]" />
                  <span className={cn("flex-1", c.done && "text-white/50 line-through")}>{c.text}</span>
                  {!readOnly && (
                    <button onClick={() => setChecklist(checklist.filter((_, j) => j !== i))} className="text-white/50 hover:text-red-300" aria-label="Remove item">
                      <Trash2 size={13} />
                    </button>
                  )}
                </li>
              ))}
            </ul>
            {!readOnly && checklist.length < 30 && (
              <form
                className="mt-2 flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (item.trim()) setChecklist([...checklist, { text: item.trim().slice(0, 200), done: false }]);
                  setItem("");
                }}
              >
                <Input value={item} onChange={(e) => setItem(e.target.value)} placeholder="Add a step" maxLength={200} />
                <Button type="submit" variant="glass">
                  Add
                </Button>
              </form>
            )}
          </Field>
        </div>
      </div>
      {!readOnly && (
        <div className="mt-6 flex flex-wrap items-center gap-2">
          {card?.canDelete && (
            <Button variant="ghost" onClick={remove} className="text-red-300">
              <Trash2 size={15} /> Delete
            </Button>
          )}
          <div className="ml-auto flex gap-2">
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="gold" onClick={save} disabled={busy || title.trim().length < 2}>
              {busy ? "Saving…" : card ? "Save card" : "Add card"}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}

function BoardForm({ open, people, me, board, onClose, onSaved, onArchived }: { open: boolean; people: Person[]; me: string; board?: Board; onClose: () => void; onSaved: (id: string) => void; onArchived?: () => void }) {
  const [name, setName] = useState(board?.name ?? "");
  const [description, setDescription] = useState(board?.description ?? "");
  const [selected, setSelected] = useState<Set<string>>(() => new Set(board ? board.members.map((m) => m.userId) : [me]));
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const confirm = useConfirm();

  const shown = useMemo(() => people.filter((p) => `${p.name} ${p.jobTitle ?? ""} ${p.role}`.toLowerCase().includes(q.toLowerCase())), [people, q]);
  const toggle = (id: string) => {
    if (id === me && !board) return;
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  };

  const save = async () => {
    setBusy(true);
    try {
      const memberIds = [...selected];
      if (board) {
        await api(`/api/v1/tasks/boards/${board.id}`, "PATCH", { name, description: description || null, memberIds });
        onSaved(board.id);
      } else {
        const r = await api<{ id: string }>("/api/v1/tasks/boards", "POST", { name, description: description || undefined, memberIds });
        setName("");
        setDescription("");
        setSelected(new Set([me]));
        onSaved(r.id);
      }
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't save the board", "error");
    } finally {
      setBusy(false);
    }
  };
  const archive = async () => {
    if (!board || !(await confirm({ title: "Archive board?", message: "It will disappear for everyone. Cards are kept in the database.", confirmLabel: "Archive", danger: true }))) return;
    try {
      await api(`/api/v1/tasks/boards/${board.id}`, "PATCH", { archived: true });
      toast("Board archived", "success");
      onArchived?.();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Couldn't archive the board", "error");
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={board ? "Board settings" : "New board"} wide>
      <div className="space-y-4">
        <Field label="Board name">
          <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="e.g. Store launch, Q1 hiring" />
        </Field>
        <Field label="Description">
          <Textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} className="min-h-16" />
        </Field>
        <Field label={`Members · ${selected.size}`} hint="Only members (and owners or admins) can see this board.">
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search people" />
          <ul className="mt-2 max-h-60 space-y-1 overflow-y-auto pr-1">
            {shown.map((p) => (
              <li key={p.userId}>
                <label className={cn("flex cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-sm hover:bg-white/5", selected.has(p.userId) && "bg-gold-400/10")}>
                  <input type="checkbox" checked={selected.has(p.userId)} onChange={() => toggle(p.userId)} className="size-4 accent-[#FBAE44]" />
                  <Avatar name={p.name} size={26} src={p.avatarUrl} />
                  <span className="flex-1 truncate">
                    {p.name}
                    {p.userId === me && <span className="text-white/50"> (you)</span>}
                  </span>
                  <span className="text-xs text-white/55">{label(p.role)}</span>
                </label>
              </li>
            ))}
          </ul>
        </Field>
      </div>
      <div className="mt-6 flex flex-wrap items-center gap-2">
        {board && (
          <Button variant="ghost" onClick={archive} className="text-red-300">
            Archive board
          </Button>
        )}
        <div className="ml-auto flex gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="gold" onClick={save} disabled={busy || name.trim().length < 2}>
            {busy ? "Saving…" : board ? "Save" : "Create board"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
