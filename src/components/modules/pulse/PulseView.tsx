"use client";

import { useState } from "react";
import { Award, HeartHandshake, Inbox, MessageSquarePlus, Sparkles, Target, TrendingDown, TrendingUp } from "lucide-react";
import type { FeedbackItem, GoalItem, ReviewType, TeamRating } from "@/modules/pulse/demo";
import { GlassCard } from "@/components/ui/GlassCard";
import { Badge, Button } from "@/components/ui/primitives";
import { Avatar, Field, Input, Modal, Progress, Select, Stars, Stat, Tabs, Textarea, useToast } from "@/components/ui/kit";
import { OverviewLine } from "@/components/charts/charts";
import { cn } from "@/lib/utils";

const tabs = [
  { id: "feedback", label: "Recent feedback" },
  { id: "team", label: "Team ratings" },
  { id: "goals", label: "Goals" },
] as const;
type TabId = (typeof tabs)[number]["id"];
const typeTone = { Manager: "navy", Peer: "navy", Self: "navy", Recognition: "gold" } as const;

export function PulseView({ feedback: initial, team, goals: initialGoals, sentiment, people }: { feedback: FeedbackItem[]; team: TeamRating[]; goals: GoalItem[]; sentiment: number[]; people: string[] }) {
  const toast = useToast();
  const [tab, setTab] = useState<TabId>("feedback");
  const [feedback, setFeedback] = useState(initial);
  const [goals, setGoals] = useState(initialGoals);
  const [newGoal, setNewGoal] = useState("");
  const [giving, setGiving] = useState(false);
  const [form, setForm] = useState<{ to: string; type: ReviewType; rating: number; good: string; better: string }>({ to: "", type: "Peer", rating: 5, good: "", better: "" });

  const give = () => {
    setFeedback((f) => [{ id: `n${Date.now()}`, to: form.to, toRole: "", from: "Sana Malik", when: "Just now", type: form.type, rating: form.rating, good: form.good, better: form.better || undefined }, ...f]);
    setGiving(false);
    setForm({ to: "", type: "Peer", rating: 5, good: "", better: "" });
    toast(form.type === "Recognition" ? "Shout-out posted to the recognition wall" : "Feedback sent");
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs tabs={tabs} value={tab} onChange={setTab} />
        <div className="flex gap-2">
          <Button onClick={() => toast("Q1 review cycle scheduled · managers notified")}>Start review cycle</Button>
          <Button variant="glass" className="!bg-white !text-navy-900" onClick={() => setGiving(true)}><MessageSquarePlus size={15} /> Give feedback</Button>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Average rating" value="4.2 ★" hint="this quarter" delay={50} />
        <Stat label="Reviews done" value="33 / 40" hint="Q4 cycle" tone="gold" delay={100} />
        <Stat label="Recognitions" value={58 + feedback.filter((f) => f.type === "Recognition").length - 1} hint="this month" tone="good" delay={150} />
        <Stat label="Pulse score" value={sentiment.at(-1)} hint="▼ 3 pts" tone="bad" delay={200} />
      </div>

      <div className="grid grid-cols-12 gap-4">
        <div className="col-span-12 xl:col-span-8">
          {tab === "feedback" && (
            <div className="grid gap-4 md:grid-cols-2">
              {feedback.map((f, i) => (
                <GlassCard key={f.id} delay={100 + i * 70} className={cn(f.type === "Recognition" && "!border-gold-400/50")} bodyClassName="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <Avatar name={f.to} size={36} />
                      <div className="leading-tight"><b className="text-sm">{f.to}</b><p className="text-xs text-white/50">from {f.from} · {f.when}</p></div>
                    </div>
                    <Badge tone={typeTone[f.type]}>{f.type === "Recognition" && <Award size={11} />} {f.type}</Badge>
                  </div>
                  <Stars value={f.rating} size={14} />
                  <p className="text-sm"><span className="text-emerald-300">Went well:</span> <span className="text-white/80">{f.good}</span></p>
                  {f.better && <p className="text-sm"><span className="text-gold-300">To improve:</span> <span className="text-white/80">{f.better}</span></p>}
                </GlassCard>
              ))}
            </div>
          )}
          {tab === "team" && (
            <GlassCard title="Team ratings" icon={<HeartHandshake size={15} />} delay={80}>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] text-sm">
                  <thead><tr className="text-left text-xs text-white/45">{["Employee", "Role", "Average", "Reviews", "Trend"].map((h) => <th key={h} className="px-3 pb-2 font-medium">{h}</th>)}</tr></thead>
                  <tbody>
                    {team.map((t) => (
                      <tr key={t.name} className="border-t border-white/[0.06]">
                        <td className="px-3 py-2.5"><span className="flex items-center gap-2"><Avatar name={t.name} size={28} />{t.name}</span></td>
                        <td className="px-3 py-2.5 text-white/65">{t.role}</td>
                        <td className="px-3 py-2.5"><span className="flex items-center gap-2"><Stars value={Math.round(t.avg)} size={12} /><b>{t.avg}</b></span></td>
                        <td className="px-3 py-2.5 tabular-nums">{t.reviews}</td>
                        <td className="px-3 py-2.5">{t.trend >= 0 ? <span className="flex items-center gap-1 text-emerald-300"><TrendingUp size={14} />+{t.trend}</span> : <span className="flex items-center gap-1 text-red-300"><TrendingDown size={14} />{t.trend}</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </GlassCard>
          )}
          {tab === "goals" && (
            <GlassCard title="My goals" icon={<Target size={15} />} delay={80} bodyClassName="space-y-4">
              {goals.map((g) => (
                <div key={g.id} className="glass-inset rounded-2xl p-4">
                  <div className="flex justify-between text-sm"><b>{g.title}</b><span className="text-white/50">due {g.due}</span></div>
                  <div className="mt-3 flex items-center gap-3">
                    <Progress value={g.progress} className="flex-1" />
                    <input type="range" min={0} max={100} step={10} value={g.progress} aria-label={`Progress for ${g.title}`} onChange={(e) => setGoals((all) => all.map((x) => (x.id === g.id ? { ...x, progress: Number(e.target.value) } : x)))} className="w-32 accent-[#FBAE44]" />
                    <b className="w-10 text-right text-sm">{g.progress}%</b>
                  </div>
                </div>
              ))}
              <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (!newGoal.trim()) return; setGoals((g) => [...g, { id: `g${Date.now()}`, title: newGoal, progress: 0, due: "—" }]); setNewGoal(""); }}>
                <Input aria-label="New goal" placeholder="Add a goal…" value={newGoal} onChange={(e) => setNewGoal(e.target.value)} />
                <Button variant="gold">Add</Button>
              </form>
            </GlassCard>
          )}
        </div>

        <div className="col-span-12 grid gap-4 md:grid-cols-2 xl:col-span-4 xl:grid-cols-1 xl:content-start">
          <GlassCard title="Ora · team sentiment" icon={<Sparkles size={15} />} delay={160} className="!border-gold-400/40">
            <div className="h-28"><OverviewLine values={sentiment} label={`${sentiment.at(-1)}`} height={120} /></div>
            <p className="mt-2 text-sm text-white/75">Morale dipped at Johar Town after 3 weeks of overtime. Suggest a team check-in this week.</p>
          </GlassCard>
          <GlassCard title="Confidential channel" icon={<Inbox size={15} />} delay={220}>
            <p className="text-sm text-white/65">Anonymous suggestions and complaints go only to the company&apos;s inquiry committee.</p>
            <Button className="mt-3 px-3 py-1.5 text-xs" onClick={() => toast("Suggestion box opens in phase 2")}>Open suggestion box</Button>
          </GlassCard>
        </div>
      </div>

      <Modal open={giving} onClose={() => setGiving(false)} title="Give feedback">
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); give(); }}>
          <Field label="Who is this for?">
            <Select required value={form.to} onChange={(e) => setForm({ ...form, to: e.target.value })}>
              <option value="">Select a colleague</option>
              {people.map((p) => <option key={p}>{p}</option>)}
            </Select>
          </Field>
          <Field label="Type">
            <Select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as ReviewType })}>
              <option value="Manager">Manager review</option><option value="Peer">Peer feedback</option><option value="Recognition">Recognition / shout-out</option>
            </Select>
          </Field>
          <Field label="Rating"><Stars value={form.rating} onChange={(rating) => setForm({ ...form, rating })} /></Field>
          <Field label="What went well"><Textarea required value={form.good} onChange={(e) => setForm({ ...form, good: e.target.value })} /></Field>
          {form.type !== "Recognition" && <Field label="What could be better"><Textarea value={form.better} onChange={(e) => setForm({ ...form, better: e.target.value })} /></Field>}
          <div className="flex justify-end gap-2"><Button type="button" onClick={() => setGiving(false)}>Cancel</Button><Button variant="gold" type="submit">Send</Button></div>
        </form>
      </Modal>
    </div>
  );
}
