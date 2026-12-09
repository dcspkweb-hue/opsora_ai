"use client";

import { useState } from "react";
import { Bot, CheckCircle2, ClipboardCheck, Plus, Workflow, Zap } from "lucide-react";
import { GlassCard } from "@/components/ui/GlassCard";
import { Badge, Button } from "@/components/ui/primitives";
import { Field, Input, Modal, Select, useToast } from "@/components/ui/kit";
import { cn } from "@/lib/utils";

type Rule = { id: string; when: string; then: string; on: boolean; runs: number };
const initialRules: Rule[] = [
  { id: "r1", when: "Someone calls in sick", then: "Offer the shift to qualified staff with no overtime", on: true, runs: 14 },
  { id: "r2", when: "A new hire joins", then: "Assign onboarding + Food Safety course", on: true, runs: 6 },
  { id: "r3", when: "A certificate expires in 30 days", then: "Assign refresher and notify manager", on: true, runs: 9 },
  { id: "r4", when: "Late 3 times in a week", then: "Notify branch supervisor", on: false, runs: 0 },
];
const agents = [
  { name: "Roster Agent", job: "Drafts next week's roster every Thursday", status: "active" },
  { name: "Payroll Checker", job: "Flags payroll anomalies before payout", status: "phase 3" },
  { name: "Onboarding Agent", job: "Runs new-hire checklists end to end", status: "active" },
  { name: "HR Helpdesk Agent", job: "Answers staff policy questions 24/7", status: "beta" },
];
const approvals = [
  { id: "a1", text: "Offer Bahria Town Sat 16:00 to Usman Tariq", by: "Roster Agent" },
  { id: "a2", text: "Send warning letter draft to Ayesha Mirza (3 late arrivals)", by: "HR Helpdesk Agent" },
];

export function AutomationsView() {
  const toast = useToast();
  const [rules, setRules] = useState(initialRules);
  const [queue, setQueue] = useState(approvals);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState({ when: "Someone calls in sick", then: "" });

  return (
    <div className="grid grid-cols-12 gap-4">
      <GlassCard className="col-span-12 xl:col-span-8" delay={60} title="When → Then rules" icon={<Workflow size={15} />} action={<Button variant="gold" className="px-3 py-1.5 text-xs" onClick={() => setAdding(true)}><Plus size={13} /> New rule</Button>}>
        <ul className="space-y-2.5">
          {rules.map((r) => (
            <li key={r.id} className="glass-inset flex flex-wrap items-center gap-3 rounded-2xl p-3.5">
              <Zap size={16} className={r.on ? "text-gold-300" : "text-white/30"} />
              <div className="min-w-[220px] flex-1 text-sm">
                <span className="text-white/50">When</span> <b>{r.when}</b> <span className="text-white/50">→ then</span> <b>{r.then}</b>
                <p className="mt-0.5 text-xs text-white/40">Ran {r.runs} times this month</p>
              </div>
              <button
                role="switch"
                aria-checked={r.on}
                aria-label={`Turn rule ${r.on ? "off" : "on"}`}
                onClick={() => setRules((all) => all.map((x) => (x.id === r.id ? { ...x, on: !x.on } : x)))}
                className={cn("relative h-7 w-12 rounded-full transition", r.on ? "bg-gold-400" : "bg-white/15")}
              >
                <span className={cn("absolute top-1 size-5 rounded-full bg-white shadow transition-all", r.on ? "left-6" : "left-1")} />
              </button>
            </li>
          ))}
        </ul>
      </GlassCard>

      <GlassCard className="col-span-12 md:col-span-6 xl:col-span-4" delay={140} title="Waiting for your approval" icon={<ClipboardCheck size={15} />} action={<Badge tone="gold">{queue.length}</Badge>}>
        {queue.length === 0 ? (
          <p className="flex items-center gap-2 text-sm text-emerald-300"><CheckCircle2 size={16} /> All caught up</p>
        ) : (
          <ul className="space-y-2.5">
            {queue.map((a) => (
              <li key={a.id} className="glass-inset space-y-2 rounded-2xl p-3 text-sm">
                <p>{a.text}</p>
                <p className="text-xs text-white/45">Suggested by {a.by}</p>
                <div className="flex gap-2">
                  <Button className="px-3 py-1 text-xs" onClick={() => setQueue((q) => q.filter((x) => x.id !== a.id))}>Reject</Button>
                  <Button variant="gold" className="px-3 py-1 text-xs" onClick={() => { setQueue((q) => q.filter((x) => x.id !== a.id)); toast("Approved · action logged in the audit trail"); }}>Approve</Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </GlassCard>

      <GlassCard className="col-span-12 md:col-span-6 xl:col-span-12" delay={200} title="AI agents" icon={<Bot size={15} />}>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {agents.map((a) => (
            <div key={a.name} className="glass-inset rounded-2xl p-4">
              <div className="flex items-center justify-between"><b className="text-sm">{a.name}</b><Badge tone={a.status === "active" ? "green" : a.status === "beta" ? "gold" : "navy"}>{a.status}</Badge></div>
              <p className="mt-1.5 text-xs text-white/55">{a.job}</p>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs text-white/45">Guardrails: pay, discipline and termination always need a human. Every AI action is logged with its reason.</p>
      </GlassCard>

      <Modal open={adding} onClose={() => setAdding(false)} title="New automation">
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); setRules((r) => [...r, { id: `r${Date.now()}`, when: draft.when, then: draft.then, on: true, runs: 0 }]); setAdding(false); toast("Rule created and switched on"); }}>
          <Field label="When">
            <Select value={draft.when} onChange={(e) => setDraft({ ...draft, when: e.target.value })}>
              {["Someone calls in sick", "A new hire joins", "A shift is still open 24 h before start", "A certificate expires in 30 days", "Late 3 times in a week", "A leave request waits 2 days"].map((w) => <option key={w}>{w}</option>)}
            </Select>
          </Field>
          <Field label="Then"><Input required placeholder="e.g. Notify the branch supervisor on WhatsApp" value={draft.then} onChange={(e) => setDraft({ ...draft, then: e.target.value })} /></Field>
          <div className="flex justify-end gap-2"><Button type="button" onClick={() => setAdding(false)}>Cancel</Button><Button variant="gold" type="submit">Create rule</Button></div>
        </form>
      </Modal>
    </div>
  );
}
