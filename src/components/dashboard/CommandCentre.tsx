"use client";

import { useState } from "react";
import Link from "next/link";
import { Activity, AlertTriangle, ArrowUpRight, CalendarCheck, ChevronDown, History, Info, PieChart, Sparkles, Users } from "lucide-react";
import type { DashboardData } from "@/modules/insights/types";
import { brand } from "@/config/brand";
import { GlassCard } from "@/components/ui/GlassCard";
import { Badge, Button, CountUp, Delta, Segmented } from "@/components/ui/primitives";
import { CoverageBars, HatchedAreaChart, OverviewLine, RoseShareChart } from "@/components/charts/charts";
import { cn } from "@/lib/utils";

const ranges = ["All", "Today", "1W", "1M"] as const;
const statusTone = { "on-time": "green", late: "red", open: "gold", done: "navy" } as const;

/**
 * Command Centre — the owner/manager home.
 * Layout follows the reference video: headline + overview on top, a "wallet"-style
 * Ora card on the right, statistics + share chart in the middle, history table below.
 * Panels reveal one after another (delay) with skeleton → content, and charts draw in.
 */
export function CommandCentre({ data }: { data: DashboardData }) {
  const [range, setRange] = useState<(typeof ranges)[number]>("All");
  const k = data.kpis;

  return (
    <div className="grid grid-cols-12 gap-4">
      {/* Headline (like the BTC/USDT card) */}
      <GlassCard className="col-span-12 md:col-span-6 xl:col-span-3" delay={100} bodyClassName="flex flex-col gap-3">
        <div className="glass-strong rounded-2xl mt-4 p-4">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-sm text-white/70">
              <span className="grid size-6 place-items-center rounded-full bg-gold-400 text-navy-900">
                <Users size={13} />
              </span>
              {data.headline.label}
            </span>
            <span className="grid size-7 place-items-center rounded-full bg-white/90 text-navy-900">
              <ArrowUpRight size={14} />
            </span>
          </div>
          <div className="mt-2 font-display text-4xl font-bold tracking-tight">
            <CountUp value={data.headline.value} />
          </div>
          <div className="text-xs text-white/50">{data.headline.sub}</div>
        </div>
        <div className="grid grid-cols-2 mt-4 gap-3">
          <div className="glass-inset rounded-2xl p-3">
            <div className="font-display text-xl font-semibold">
              <CountUp value={k[0].value} decimals={1} suffix="%" />
            </div>
            <div className="text-xs text-white/50">{k[0].label}</div>
          </div>
          <div className="flex flex-col justify-between rounded-2xl bg-white/90 p-3 text-navy-900">
            <div className="font-display text-xl font-semibold">+{data.headline.delta}%</div>
            <div className="text-xs text-navy-700/70">vs last week</div>
          </div>
        </div>
      </GlassCard>

      {/* Overview line */}
      <GlassCard className="col-span-12 md:col-span-6 xl:col-span-4" delay={200} title="Overview" icon={<Activity size={15} />} action={<Badge tone="gold">Live</Badge>} bodyClassName="min-h-[170px]">
        <div className="grid h-full grid-cols-[1fr_auto] gap-4">
          <OverviewLine values={data.trend.map((t) => t.attended)} label={`+${data.headline.delta}%`} />
          <ul className="flex flex-col justify-center gap-3 text-right">
            {k.slice(1).map((kpi) => (
              <li key={kpi.label}>
                <div className="font-display text-lg font-semibold">
                  <CountUp value={kpi.value} decimals={kpi.suffix === "%" ? 1 : 0} suffix={kpi.suffix} />
                </div>
                <div className="flex items-center justify-end gap-1.5 text-[11px] text-white/50">
                  {kpi.label} <Delta value={kpi.delta} invert={kpi.label.includes("Late") || kpi.label.includes("cost")} />
                </div>
              </li>
            ))}
          </ul>
        </div>
      </GlassCard>

      {/* Ora brief (like the "Your Wallet" card) */}
      <GlassCard
        className="col-span-12 xl:col-span-5"
        delay={300}
        title={`${brand.assistant}'s brief`}
        icon={<Sparkles size={15} />}
        action={
          <Link href="/insights">
            <Button variant="gold" className="px-3 py-1 text-xs">
              Open Insights
            </Button>
          </Link>
        }
      >
        <div className="grid h-full gap-4 sm:grid-cols-[1fr_1.1fr]">
          <ul className="space-y-2.5 text-sm">
            {data.brief.map((b, i) => (
              <li key={b} className="glass-strong flex gap-3 rounded-2xl px-3.5 py-2.5 animate-reveal" style={{ animationDelay: `${700 + i * 120}ms` }}>
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-gold-400 shadow-[0_0_10px_#FBAE44]" />
                {b}
              </li>
            ))}
          </ul>
          <div>
            <div className="mb-2 flex items-center justify-between text-xs text-white/50">
              <span>Shift coverage this week</span>
              <span className="font-semibold text-gold-300">target 90%</span>
            </div>
            <CoverageBars data={data.coverage} />
          </div>
        </div>
      </GlassCard>

      {/* Statistics (the hatched chart) */}
      <GlassCard
        className="col-span-12 xl:col-span-7"
        delay={420}
        title="Attendance statistics"
        icon={<CalendarCheck size={15} />}
        action={
          <button className="glass-strong flex items-center gap-1.5 rounded-full px-3 py-1 text-xs text-white/80">
            Monthly <ChevronDown size={13} />
          </button>
        }
        bodyClassName="min-h-[250px]"
      >
        <div className="mb-2 flex flex-wrap gap-4 text-xs text-white/70">
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-gold-400" /> Attended
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full border border-dashed border-white/60" /> Scheduled
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-navy-300" /> 14 branches
          </span>
        </div>
        <div>
          <HatchedAreaChart data={data.trend} />
        </div>
      </GlassCard>

      {/* Branch share (the tilted rose / pie) */}
      <GlassCard className="col-span-12 md:col-span-6 xl:col-span-5" delay={520} title="Staff hours by branch" icon={<PieChart size={15} />} bodyClassName="min-h-[250px]">
        <RoseShareChart data={data.branchShare} />
      </GlassCard>

      {/* Alerts */}
      <GlassCard className="col-span-12 md:col-span-6 xl:col-span-4" delay={620} title="AI alerts" icon={<AlertTriangle size={15} />} action={<Badge tone="red">{data.alerts.filter((a) => a.level === "high").length} high</Badge>}>
        <ul className="space-y-2.5">
          {data.alerts.map((a, i) => (
            <li key={a.title} className="animate-reveal" style={{ animationDelay: `${900 + i * 100}ms` }}>
              <Link href={a.href} className="glass-inset flex items-start gap-3 rounded-2xl p-3 transition hover:bg-white/[0.06]">
                {a.level === "info" ? <Info size={16} className="mt-0.5 text-navy-200" /> : <AlertTriangle size={16} className={cn("mt-0.5", a.level === "high" ? "text-red-300" : "text-gold-300")} />}
                <span>
                  <span className="block text-sm font-semibold">{a.title}</span>
                  <span className="block text-xs text-white/50">{a.detail}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </GlassCard>

      {/* History table */}
      <GlassCard className="col-span-12 xl:col-span-8" delay={720} title="Live activity" icon={<History size={15} />} action={<Segmented options={ranges} value={range} onChange={setRange} />}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="text-left text-xs text-white/45">
                {["Time", "Employee", "Branch", "Activity", "Status"].map((h) => (
                  <th key={h} className="px-3 pb-2 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.activity.map((r, i) => (
                <tr key={i} className="animate-reveal" style={{ animationDelay: `${1000 + i * 90}ms` }}>
                  <td className="glass-inset rounded-l-2xl border-r-0 px-3 py-3 tabular-nums text-white/70">{r.time}</td>
                  <td className="glass-inset border-x-0 px-3 py-3 font-medium">{r.employee}</td>
                  <td className="glass-inset border-x-0 px-3 py-3 text-white/70">{r.branch}</td>
                  <td className="glass-inset border-x-0 px-3 py-3 text-white/70">{r.action}</td>
                  <td className="glass-inset rounded-r-2xl border-l-0 px-3 py-3">
                    <Badge tone={statusTone[r.status]}>{r.status.replace("-", " ")}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <style>{`table{border-collapse:separate;border-spacing:0 6px}`}</style>
        </div>
      </GlassCard>
    </div>
  );
}
