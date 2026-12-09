"use client";

import { useState } from "react";
import { BarChart3, Download, Flame, Sparkles, Trophy, Wallet } from "lucide-react";
import type { DashboardData } from "@/modules/insights/types";
import type { BranchScore, DrillRow } from "@/modules/insights/demo-analytics";
import { GlassCard } from "@/components/ui/GlassCard";
import { Badge, Button, Segmented } from "@/components/ui/primitives";
import { Avatar, Stat, useToast } from "@/components/ui/kit";
import { HatchedAreaChart } from "@/components/charts/charts";
import { cn } from "@/lib/utils";

const days = ["Sat", "Sun", "Mon", "Tue", "Wed", "Thu", "Fri"];

export function InsightsView({ data, branches, heat, drill }: { data: DashboardData; branches: BranchScore[]; heat: number[][]; drill: DrillRow[] }) {
  const toast = useToast();
  const [range, setRange] = useState<"Daily" | "Weekly" | "Monthly">("Monthly");
  const [q, setQ] = useState("");
  const [answer, setAnswer] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const ask = async (question: string) => {
    if (!question.trim()) return;
    setBusy(true);
    try {
      const r = await fetch("/api/v1/ai/chat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ message: question }) });
      const d = await r.json();
      setAnswer(r.ok ? d.answer : d.error);
    } catch {
      setAnswer("Couldn't reach Ora. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const exportCsv = () => {
    const rows = [["Branch", "Score", "Attendance %", "Late %", "Overtime h", "Labour cost %"], ...branches.map((b) => [b.name, b.score, b.attendance, b.late, b.overtime, b.labourCost])];
    const url = URL.createObjectURL(new Blob([rows.map((r) => r.join(",")).join("\n")], { type: "text/csv" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: "opsora-branch-report.csv" });
    a.click();
    URL.revokeObjectURL(url);
    toast("Report downloaded");
  };

  const maxLabour = Math.max(...branches.map((b) => b.labourCost));

  return (
    <div className="space-y-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(q);
        }}
        className="glass flex items-center gap-3 rounded-full !border-gold-400/50 p-1.5 pl-5 animate-reveal"
      >
        <Sparkles size={18} className="shrink-0 text-gold-300" />
        <input value={q} onChange={(e) => setQ(e.target.value)} aria-label="Ask a question about your data" placeholder="Ask in plain words: Which branch has the highest overtime this month?" className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-white/40" />
        <Button variant="gold" disabled={busy}>{busy ? "Thinking…" : "Ask Ora"}</Button>
      </form>
      {answer && (
        <div className="glass-strong whitespace-pre-line rounded-3xl p-4 text-sm animate-reveal">
          <span className="mr-2 font-semibold text-gold-300">Ora:</span>
          {answer}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <Stat label="Headcount" value="386" hint="14 branches" delay={50} />
        <Stat label="Attendance" value="91.7%" hint="▲ 2.1%" tone="good" delay={100} />
        <Stat label="Late arrivals" value="4.6%" hint="▼ 0.8%" tone="good" delay={150} />
        <Stat label="Turnover (90 days)" value="6.2%" hint="▲ 0.4%" tone="bad" delay={200} />
        <Stat label="Labour cost / sales" value="17.8%" hint="target 18%" tone="gold" delay={250} />
      </div>

      <div className="grid grid-cols-12 gap-4">
        <GlassCard
          className="col-span-12 xl:col-span-8"
          delay={150}
          title="Attendance trend"
          icon={<BarChart3 size={15} />}
          action={
            <div className="flex items-center gap-2">
              <Segmented options={["Daily", "Weekly", "Monthly"] as const} value={range} onChange={setRange} />
              <button onClick={exportCsv} className="glass-strong grid size-8 place-items-center rounded-full" aria-label="Export CSV">
                <Download size={14} />
              </button>
            </div>
          }
        >
          <div>
            <HatchedAreaChart key={range} data={range === "Monthly" ? data.trend : data.trend.slice(-7)} />
          </div>
        </GlassCard>

        <GlassCard className="col-span-12 md:col-span-6 xl:col-span-4" delay={220} title="Branch leaderboard" icon={<Trophy size={15} />} action={<Badge tone="navy">Health score</Badge>}>
          <ol className="space-y-2.5">
            {branches.map((b, i) => (
              <li key={b.name} className="flex items-center gap-3 text-sm animate-reveal" style={{ animationDelay: `${500 + i * 70}ms` }}>
                <span className={cn("grid size-6 place-items-center rounded-full text-xs font-bold", i === 0 ? "bg-gold-400 text-navy-900" : "bg-white/10")}>{i + 1}</span>
                <span className="w-28 truncate">{b.name}</span>
                <span className="glass-inset h-2 flex-1 overflow-hidden rounded-full">
                  <span className={cn("block h-full rounded-full", b.score >= 80 ? "bg-gold-400" : "bg-white/40")} style={{ width: `${b.score}%` }} />
                </span>
                <b className="w-8 text-right tabular-nums">{b.score}</b>
              </li>
            ))}
          </ol>
        </GlassCard>

        <GlassCard className="col-span-12 md:col-span-6 xl:col-span-4" delay={280} title="Labour cost / sales" icon={<Wallet size={15} />} action={<Badge tone="gold">target 18%</Badge>}>
          <div className="space-y-2">
            {branches.map((b) => (
              <div key={b.name} className="flex items-center gap-2 text-xs">
                <span className="w-24 truncate text-white/65">{b.name}</span>
                <span className="relative h-5 flex-1">
                  <span className={cn("absolute inset-y-0 left-0 rounded-md", b.labourCost > 18 ? "bg-red-400/60" : "bg-gold-400/80")} style={{ width: `${(b.labourCost / maxLabour) * 100}%` }} />
                  <span className="absolute inset-y-[-3px] border-l border-dashed border-white/50" style={{ left: `${(18 / maxLabour) * 100}%` }} />
                </span>
                <span className="w-10 text-right tabular-nums">{b.labourCost}%</span>
              </div>
            ))}
          </div>
        </GlassCard>

        <GlassCard className="col-span-12 md:col-span-6 xl:col-span-4" delay={340} title="Overtime heatmap" icon={<Flame size={15} />}>
          <div className="grid grid-cols-[80px_repeat(7,minmax(0,1fr))] gap-1 text-[10px]">
            <span />
            {days.map((d) => <span key={d} className="text-center text-white/45">{d}</span>)}
            {heat.map((row, ri) => (
              <div key={ri} className="contents">
                <span className="truncate text-white/60">{branches[ri]?.name}</span>
                {row.map((v, ci) => (
                  <span key={ci} title={`${v} h`} className="aspect-square rounded-md" style={{ background: `rgba(251,174,68,${0.08 + v / 11})` }} />
                ))}
              </div>
            ))}
          </div>
          <p className="mt-2 text-[11px] text-white/45">Darker = more overtime hours</p>
        </GlassCard>

        <GlassCard className="col-span-12 md:col-span-6 xl:col-span-4 !border-gold-400/40" delay={400} title="Ora weekly summary" icon={<Sparkles size={15} />}>
          <ul className="space-y-2 text-sm text-white/75">
            <li>• Attendance up 2.1% after the Gulberg roster change.</li>
            <li>• Johar Town overtime is 41% above forecast. Consider 2 part-timers Fri–Sun.</li>
            <li>• 3 employees show attrition risk (late streaks + low pulse score).</li>
          </ul>
          <Button className="mt-3 px-3 py-1.5 text-xs" onClick={() => toast("Weekly report emailed to owners")}>Email to owners</Button>
        </GlassCard>

        <GlassCard className="col-span-12" delay={460} title="Drill-down · Company › Lahore › Johar Town">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-sm">
              <thead>
                <tr className="text-left text-xs text-white/45">
                  {["Employee", "Role", "Scheduled", "Attended", "Late", "Overtime (h)", "Attendance"].map((h) => <th key={h} className="px-3 pb-2 font-medium">{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {drill.map((r) => {
                  const pct = Math.round((r.attended / r.scheduled) * 100);
                  return (
                    <tr key={r.name} className="border-t border-white/[0.06]">
                      <td className="px-3 py-2.5"><span className="flex items-center gap-2"><Avatar name={r.name} size={28} /> {r.name}</span></td>
                      <td className="px-3 py-2.5 text-white/70">{r.role}</td>
                      <td className="px-3 py-2.5 tabular-nums">{r.scheduled}</td>
                      <td className="px-3 py-2.5 tabular-nums">{r.attended}</td>
                      <td className="px-3 py-2.5 tabular-nums">{r.late}</td>
                      <td className="px-3 py-2.5 tabular-nums">{r.overtime}</td>
                      <td className="px-3 py-2.5"><Badge tone={pct >= 90 ? "green" : pct >= 85 ? "gold" : "red"}>{pct}%</Badge></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </GlassCard>
      </div>
    </div>
  );
}
