"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Calculator, CheckCircle2, Download, Loader2, Lock, LockOpen, Plus, Search, Send, Settings2, Trash2, Wallet } from "lucide-react";
import { Empty, Field, Input, Modal, Select, Stat, Tabs, useConfirm, useToast } from "@/components/ui/kit";
import { Badge, Button } from "@/components/ui/primitives";
import { GlassCard } from "@/components/ui/GlassCard";
import { Toggle } from "@/components/modules/workspace/whatsapp/shared";
import { cn } from "@/lib/utils";
import type { payrollPage } from "@/modules/payroll/service";

type Data = Awaited<ReturnType<typeof payrollPage>>;
type Line = Data["lines"][number];
type Person = Data["people"][number];
type View = "salaries" | "setup" | "rules";

const WEEKDAYS = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"] as const;
const dayName = (d: string) => d.charAt(0) + d.slice(1, 3).toLowerCase();

async function api<T = unknown>(url: string, method = "GET", body?: unknown): Promise<T> {
  const r = await fetch(url, { method, cache: "no-store", headers: body ? { "content-type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error ?? "Something went wrong");
  return data as T;
}

/** The last 12 months up to this one, newest first, plus any older month that has a payroll. */
function monthOptions(thisMonth: string, withRuns: string[]) {
  const out: string[] = [];
  let [y, m] = thisMonth.split("-").map(Number);
  for (let i = 0; i < 12; i++) {
    out.push(`${y}-${String(m).padStart(2, "0")}`);
    m -= 1;
    if (m === 0) {
      m = 12;
      y -= 1;
    }
  }
  return [...new Set([...out, ...withRuns])].sort().reverse();
}
const monthLabel = (month: string) => new Date(`${month}-15T12:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

export function PayrollView({ initial, thisMonth, isAdmin }: { initial: Data; thisMonth: string; isAdmin: boolean }) {
  const toast = useToast();
  const confirm = useConfirm();
  const router = useRouter();
  const [data, setData] = useState(initial);
  const [view, setView] = useState<View>("salaries");
  const [busy, setBusy] = useState("");
  const [q, setQ] = useState("");
  const [line, setLine] = useState<Line | null>(null);
  const [person, setPerson] = useState<Person | null>(null);

  const money = (n: number) => `${data.currency} ${Math.round(n).toLocaleString("en-US")}`;
  const finalized = data.run?.status === "FINALIZED";
  const months = useMemo(() => monthOptions(thisMonth, data.months.map((m) => m.month)), [thisMonth, data.months]);
  const statusOf = (month: string) => data.months.find((m) => m.month === month)?.status;
  const noSalary = data.people.filter((p) => !p.salary).length;
  const shown = <T extends { name: string; branch: string }>(list: T[]) => list.filter((l) => !q.trim() || `${l.name} ${l.branch}`.toLowerCase().includes(q.trim().toLowerCase()));

  async function load(month = data.month) {
    const next = await api<Data>(`/api/v1/payroll?month=${month}`);
    setData(next);
    router.replace(`/payroll?month=${month}`, { scroll: false });
  }
  async function act(name: string, work: () => Promise<unknown>, done: string) {
    setBusy(name);
    try {
      await work();
      await load();
      toast(done, "success");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Something went wrong", "error");
    } finally {
      setBusy("");
    }
  }

  const calculate = () => act("calc", () => api("/api/v1/payroll/calculate", "POST", { month: data.month }), data.run ? "Salaries worked out again" : "Salaries worked out");
  const submit = async () => {
    if (!(await confirm({ title: "Send to the owner?", message: `The ${monthLabel(data.month)} salaries of your team (${data.lines.length}) go to the owner for approval.`, confirmLabel: "Send" }))) return;
    await act("submit", () => api("/api/v1/payroll/submit", "POST", { month: data.month }), "Sent to the owner for approval");
  };
  const finalize = async (reopen = false) => {
    const ok = await confirm(
      reopen
        ? { title: "Reopen this month?", message: "The lines can be worked out and changed again.", confirmLabel: "Reopen" }
        : { title: `Finalize ${monthLabel(data.month)}?`, message: `${data.totals.employees} salaries, ${money(data.totals.net)} in total. The month is locked after this; you can reopen it.`, confirmLabel: "Finalize" },
    );
    if (!ok) return;
    await act(reopen ? "reopen" : "finalize", () => api("/api/v1/payroll/finalize", "POST", { month: data.month, reopen }), reopen ? "Month reopened" : "Payroll finalized");
  };

  return (
    <div className="min-w-0 space-y-5">
      {/* Month and actions */}
      <div className="glass flex flex-wrap items-end gap-3 rounded-3xl p-4">
        <Field label="Month">
          <Select
            value={data.month}
            disabled={!!busy}
            onChange={(e) => {
              setBusy("load");
              load(e.target.value)
                .catch((err) => toast(err instanceof Error ? err.message : "Could not load", "error"))
                .finally(() => setBusy(""));
            }}
            className="min-w-48"
          >
            {months.map((m) => (
              <option key={m} value={m}>
                {monthLabel(m)}
                {statusOf(m) === "FINALIZED" ? " · finalized" : statusOf(m) ? " · draft" : ""}
              </option>
            ))}
          </Select>
        </Field>
        <div className="flex flex-wrap items-center gap-2 pb-0.5">
          {finalized ? <Badge tone="green"><Lock size={12} /> Finalized</Badge> : data.run ? <Badge tone="gold">Draft</Badge> : <Badge>Not worked out yet</Badge>}
          {data.run && <span className="text-xs text-white/55">Worked out {new Date(data.run.calculatedAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>}
        </div>
        <div className="ml-auto flex flex-wrap gap-2">
          {!finalized && (
            <Button variant={data.run ? "glass" : "gold"} disabled={!!busy} onClick={() => void calculate()}>
              {busy === "calc" ? <Loader2 size={15} className="animate-spin" /> : <Calculator size={15} />} {data.run ? "Work out again" : "Work out salaries"}
            </Button>
          )}
          {!isAdmin && data.run && !finalized && data.lines.length > 0 && (
            <Button variant="gold" disabled={!!busy} onClick={() => void submit()}>
              {busy === "submit" ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />} Send to owner
            </Button>
          )}
          {isAdmin && data.run && (finalized ? (
            <Button disabled={!!busy} onClick={() => void finalize(true)}>
              {busy === "reopen" ? <Loader2 size={15} className="animate-spin" /> : <LockOpen size={15} />} Reopen
            </Button>
          ) : (
            <Button variant="gold" disabled={!!busy || !data.lines.length} onClick={() => void finalize()}>
              {busy === "finalize" ? <Loader2 size={15} className="animate-spin" /> : <CheckCircle2 size={15} />} Finalize
            </Button>
          ))}
          {data.run && data.lines.length > 0 && (
            <a href={`/api/v1/payroll/export?month=${data.month}`} className="inline-flex h-10 items-center gap-2 rounded-full border border-white/15 px-4 text-sm font-semibold text-white hover:bg-white/10">
              <Download size={15} /> Export CSV
            </a>
          )}
        </div>
      </div>

      {/* Totals */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Employees" value={data.run ? data.totals.employees : data.people.length} hint={noSalary ? `${noSalary} without a salary` : "All have a salary"} tone={noSalary ? "bad" : "good"} />
        <Stat label="Salaries and allowances" value={money(data.totals.gross)} hint={monthLabel(data.month)} />
        <Stat label="Deductions" value={money(data.totals.deductions)} hint="Absences, unpaid leave, lates and deductions" tone={data.totals.deductions ? "gold" : "neutral"} />
        <Stat label="Net pay" value={money(data.totals.net)} hint={isAdmin ? (data.totals.submitted ? `${data.totals.submitted} sent by managers` : "To be paid") : data.totals.submitted ? "Sent to the owner" : "Not sent yet"} tone="good" />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Tabs<View> value={view} onChange={setView} tabs={[{ id: "salaries", label: "Salaries", count: data.lines.length || undefined }, { id: "setup", label: "Pay setup", count: noSalary || undefined }, { id: "rules", label: "Rules" }]} />
        {view !== "rules" && (
          <label className="glass-inset ml-auto flex min-w-56 items-center gap-2 rounded-full px-3 py-2">
            <Search size={14} className="text-white/50" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or branch" className="w-full bg-transparent text-sm text-white outline-none placeholder:text-white/40" />
          </label>
        )}
      </div>

      {view === "salaries" &&
        (!data.run ? (
          <GlassCard title="No payroll for this month yet" icon={<Wallet size={15} />}>
            <p className="text-sm text-white/70">
              Set each employee&apos;s salary in <b>Pay setup</b>, then press <b>Work out salaries</b>. Opsora counts working days, attendance, approved leave and late arrivals, applies the <b>Rules</b>, and shows every step.
            </p>
          </GlassCard>
        ) : !data.lines.length ? (
          <Empty text="No employees in this payroll." />
        ) : (
          <div className="glass overflow-hidden rounded-3xl">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-sm">
                <thead className="text-left text-xs text-white/55">
                  <tr className="border-b border-white/10">
                    <th className="px-4 py-3 font-medium">Employee</th>
                    <th className="px-3 py-3 text-right font-medium">Salary</th>
                    <th className="px-3 py-3 text-center font-medium">Present</th>
                    <th className="px-3 py-3 text-center font-medium">Absent</th>
                    <th className="px-3 py-3 text-center font-medium">Leave</th>
                    <th className="px-3 py-3 text-center font-medium">Late</th>
                    <th className="px-3 py-3 text-right font-medium">Deductions</th>
                    <th className="px-3 py-3 text-right font-medium">Allowances</th>
                    <th className="px-3 py-3 text-right font-medium">Adjustment</th>
                    <th className="px-4 py-3 text-right font-medium">Net pay</th>
                  </tr>
                </thead>
                <tbody>
                  {shown(data.lines).map((l) => {
                    const cut = l.absenceDeduction + l.unpaidLeaveDeduction + l.lateDeduction + l.deductions;
                    return (
                      <tr key={l.id} onClick={() => setLine(l)} className="cursor-pointer border-b border-white/5 transition hover:bg-white/[0.04]">
                        <td className="px-4 py-3">
                          <b className="block text-white">{l.name}</b>
                          <span className="text-xs text-white/55">{[l.jobTitle, l.branch].filter(Boolean).join(" · ")}</span>
                          {l.submitted && !finalized && <span className="ml-2 text-[11px] font-semibold text-emerald-300">Sent</span>}
                          {!l.baseSalary && <span className="ml-2 text-[11px] font-semibold text-red-300">No salary</span>}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums">{money(l.baseSalary)}</td>
                        <td className="px-3 py-3 text-center tabular-nums">{l.presentDays}/{l.workingDays}</td>
                        <td className={cn("px-3 py-3 text-center tabular-nums", l.absentDays > 0 && "text-red-300")}>{l.absentDays}</td>
                        <td className="px-3 py-3 text-center tabular-nums">{l.paidLeaveDays + l.unpaidLeaveDays}</td>
                        <td className={cn("px-3 py-3 text-center tabular-nums", l.lateCount > 0 && "text-gold-700")}>{l.lateCount}</td>
                        <td className="px-3 py-3 text-right tabular-nums text-red-300">{cut ? `−${money(cut)}` : "—"}</td>
                        <td className="px-3 py-3 text-right tabular-nums text-emerald-300">{l.allowances ? `+${money(l.allowances)}` : "—"}</td>
                        <td className="px-3 py-3 text-right tabular-nums">{l.adjustment ? `${l.adjustment > 0 ? "+" : "−"}${money(Math.abs(l.adjustment))}` : "—"}</td>
                        <td className="px-4 py-3 text-right font-semibold tabular-nums text-white">{money(l.net)}</td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="text-sm">
                    <td className="px-4 py-3 font-semibold text-white" colSpan={9}>Total net pay</td>
                    <td className="px-4 py-3 text-right font-bold tabular-nums text-white">{money(data.totals.net)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        ))}

      {view === "setup" && (
        <div className="space-y-2">
          <p className="text-xs text-white/60">Monthly salary, and the allowances and deductions paid every month. Changes count the next time salaries are worked out.</p>
          {!data.people.length ? (
            <Empty text="No active employees here yet." />
          ) : (
            shown(data.people).map((p) => (
              <button key={p.id} type="button" onClick={() => setPerson(p)} className="glass flex w-full flex-wrap items-center gap-3 rounded-2xl px-4 py-3 text-left transition hover:ring-1 hover:ring-gold-400/40">
                <span className="min-w-0 flex-1">
                  <b className="block truncate text-sm text-white">{p.name}</b>
                  <span className="text-xs text-white/55">{[p.jobTitle, p.branch].filter(Boolean).join(" · ")}</span>
                </span>
                {p.items.length > 0 && <Badge>{p.items.length} item{p.items.length === 1 ? "" : "s"}</Badge>}
                {p.salary ? <b className="tabular-nums text-white">{money(p.salary)}</b> : <Badge tone="red">No salary</Badge>}
              </button>
            ))
          )}
        </div>
      )}

      {view === "rules" && <Rules data={data} canEdit={data.canEditRules} onSaved={() => load()} />}

      {line && <LineModal line={line} money={money} locked={finalized} onClose={() => setLine(null)} onSaved={() => load()} />}
      {person && <PayModal person={person} currency={data.currency} onClose={() => setPerson(null)} onSaved={() => load()} />}
    </div>
  );
}

function LineModal({ line, money, locked, onClose, onSaved }: { line: Line; money: (n: number) => string; locked: boolean; onClose: () => void; onSaved: () => Promise<void> }) {
  const toast = useToast();
  const [adjustment, setAdjustment] = useState(String(line.adjustment || ""));
  const [note, setNote] = useState(line.note);
  const [saving, setSaving] = useState(false);
  const rows: [string, string, string?][] = [
    ["Monthly salary", money(line.baseSalary)],
    ["One day of pay", money(line.dayRate)],
    ["Working days counted", `${line.workingDays}`, `${line.presentDays} present · ${line.paidLeaveDays} paid leave · ${line.unpaidLeaveDays} unpaid leave · ${line.absentDays} absent`],
    ["Absences", line.absenceDeduction ? `−${money(line.absenceDeduction)}` : "—", `${line.absentDays} day${line.absentDays === 1 ? "" : "s"} (days before joining count too)`],
    ["Unpaid leave", line.unpaidLeaveDeduction ? `−${money(line.unpaidLeaveDeduction)}` : "—"],
    ["Late arrivals", line.lateDeduction ? `−${money(line.lateDeduction)}` : "—", `${line.lateCount} late`],
    ...line.items.map((i): [string, string] => [i.label, `${i.amount > 0 ? "+" : "−"}${money(Math.abs(i.amount))}`]),
  ];
  async function save() {
    setSaving(true);
    try {
      await api(`/api/v1/payroll/lines/${line.id}`, "PATCH", { adjustment: Math.round(Number(adjustment) || 0), note });
      await onSaved();
      toast("Saved", "success");
      onClose();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not save", "error");
    } finally {
      setSaving(false);
    }
  }
  return (
    <Modal open onClose={onClose} title={`${line.name} · salary`}>
      <div className="space-y-1.5">
        {rows.map(([label, value, hint]) => (
          <div key={label} className="flex items-start justify-between gap-3 rounded-xl bg-white/[0.03] px-3 py-2 text-sm">
            <span className="min-w-0">
              <span className="text-white/80">{label}</span>
              {hint && <span className="block text-xs text-white/50">{hint}</span>}
            </span>
            <b className="shrink-0 tabular-nums text-white">{value}</b>
          </div>
        ))}
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <Field label="Adjustment this month" hint="Bonus as a positive number, extra deduction as a negative one">
          <Input type="number" inputMode="numeric" value={adjustment} onChange={(e) => setAdjustment(e.target.value)} disabled={locked} placeholder="0" />
        </Field>
        <Field label="Note" hint="Why, for the owner and the CSV">
          <Input value={note} onChange={(e) => setNote(e.target.value)} disabled={locked} maxLength={300} placeholder="e.g. Eid bonus" />
        </Field>
      </div>
      <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-gold-400/30 bg-gold-400/10 px-4 py-3">
        <span className="text-sm text-white/80">Net pay</span>
        <b className="text-lg tabular-nums text-white">{money(Math.max(0, line.net - line.adjustment + (Math.round(Number(adjustment) || 0))))}</b>
      </div>
      {!locked && (
        <div className="mt-4 flex justify-end">
          <Button variant="gold" disabled={saving} onClick={() => void save()}>
            {saving ? <Loader2 size={15} className="animate-spin" /> : <CheckCircle2 size={15} />} Save
          </Button>
        </div>
      )}
    </Modal>
  );
}

function PayModal({ person, currency, onClose, onSaved }: { person: Person; currency: string; onClose: () => void; onSaved: () => Promise<void> }) {
  const toast = useToast();
  const [salary, setSalary] = useState(person.salary ? String(person.salary) : "");
  const [items, setItems] = useState(person.items.map((i) => ({ label: i.label, amount: String(i.amount) })));
  const [saving, setSaving] = useState(false);
  async function save() {
    const list = items.filter((i) => i.label.trim() && Number(i.amount));
    setSaving(true);
    try {
      await api(`/api/v1/payroll/pay/${person.id}`, "PUT", { monthlySalary: salary.trim() ? Math.round(Number(salary)) : null, items: list.map((i) => ({ label: i.label.trim(), amount: Math.round(Number(i.amount)) })) });
      await onSaved();
      toast("Pay saved", "success");
      onClose();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not save", "error");
    } finally {
      setSaving(false);
    }
  }
  return (
    <Modal open onClose={onClose} title={`${person.name} · pay`}>
      <Field label={`Monthly salary (${currency})`}>
        <Input type="number" inputMode="numeric" min={0} value={salary} onChange={(e) => setSalary(e.target.value)} placeholder="e.g. 60000" />
      </Field>
      <div className="mt-4 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold text-white">Every month</span>
          <Button variant="ghost" className="h-8 px-3 text-xs" disabled={items.length >= 20} onClick={() => setItems([...items, { label: "", amount: "" }])}>
            <Plus size={13} /> Add
          </Button>
        </div>
        {!items.length && <p className="text-xs text-white/55">No allowances or deductions. Add e.g. &quot;House rent&quot; 10000, or &quot;Loan&quot; -5000.</p>}
        {items.map((it, i) => (
          <div key={i} className="flex items-center gap-2">
            <Input value={it.label} onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} placeholder="Label" maxLength={60} className="min-w-0 flex-1" />
            <Input type="number" inputMode="numeric" value={it.amount} onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)))} placeholder="+ / − amount" className="w-36" />
            <button type="button" aria-label="Remove" onClick={() => setItems(items.filter((_, j) => j !== i))} className="grid size-9 shrink-0 place-items-center rounded-full text-white/60 hover:bg-white/10 hover:text-red-300">
              <Trash2 size={15} />
            </button>
          </div>
        ))}
        <p className="text-xs text-white/50">Positive amounts are allowances, negative ones deductions.</p>
      </div>
      <div className="mt-4 flex justify-end">
        <Button variant="gold" disabled={saving} onClick={() => void save()}>
          {saving ? <Loader2 size={15} className="animate-spin" /> : <CheckCircle2 size={15} />} Save pay
        </Button>
      </div>
    </Modal>
  );
}

function Rules({ data, canEdit, onSaved }: { data: Data; canEdit: boolean; onSaved: () => Promise<void> }) {
  const toast = useToast();
  const [r, setR] = useState(data.rules);
  const [saving, setSaving] = useState(false);
  const set = <K extends keyof typeof r>(k: K, v: (typeof r)[K]) => setR({ ...r, [k]: v });
  async function save() {
    setSaving(true);
    try {
      await api("/api/v1/payroll/settings", "PUT", r);
      await onSaved();
      toast("Rules saved. Work out the salaries again to use them.", "success");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not save", "error");
    } finally {
      setSaving(false);
    }
  }
  return (
    <GlassCard title="How salaries are worked out" icon={<Settings2 size={15} />} action={!canEdit ? <Badge>Owner or admin can change</Badge> : undefined}>
      <fieldset disabled={!canEdit} className="space-y-4">
        <Field label="One day of pay is the salary divided by" hint="Used for absences, unpaid leave and lates">
          <Select value={r.dayBasis} onChange={(e) => set("dayBasis", e.target.value as typeof r.dayBasis)}>
            <option value="FIXED_30">30 days</option>
            <option value="CALENDAR_DAYS">The days of the month (28–31)</option>
            <option value="WORKING_DAYS">The working days of the month</option>
          </Select>
        </Field>
        <Toggle checked={r.deductAbsences} onChange={(v) => set("deductAbsences", v)} label="Deduct absences" hint="A working day without attendance and without approved leave costs one day of pay." disabled={!canEdit} />
        <Toggle checked={r.deductUnpaidLeave} onChange={(v) => set("deductUnpaidLeave", v)} label="Deduct unpaid leave" hint="Approved leave of the Unpaid type costs one day of pay per day. Other leave is paid." disabled={!canEdit} />
        <Field label="Late arrivals" hint="Days with a late clock-in">
          <Select value={r.latesPerDay} onChange={(e) => set("latesPerDay", Number(e.target.value))}>
            <option value={0}>Never deduct for lates</option>
            {[2, 3, 4, 5, 6].map((n) => (
              <option key={n} value={n}>
                Every {n} lates cost one day of pay
              </option>
            ))}
          </Select>
        </Field>
        <div>
          <span className="text-sm font-semibold text-white">Weekend</span>
          <p className="text-xs text-white/55">For employees without a work schedule. A schedule (Settings → Attendance) always comes first.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {WEEKDAYS.map((d) => {
              const on = r.weekendDays.includes(d);
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => set("weekendDays", on ? r.weekendDays.filter((x) => x !== d) : [...r.weekendDays, d])}
                  className={cn("rounded-full px-3 py-1.5 text-xs font-semibold ring-1 transition", on ? "bg-gold-400/20 text-gold-700 ring-gold-400/40" : "text-white/70 ring-white/15 hover:bg-white/10")}
                >
                  {dayName(d)}
                </button>
              );
            })}
          </div>
        </div>
      </fieldset>
      {canEdit && (
        <div className="mt-5 flex justify-end">
          <Button variant="gold" disabled={saving} onClick={() => void save()}>
            {saving ? <Loader2 size={15} className="animate-spin" /> : <CheckCircle2 size={15} />} Save rules
          </Button>
        </div>
      )}
    </GlassCard>
  );
}
