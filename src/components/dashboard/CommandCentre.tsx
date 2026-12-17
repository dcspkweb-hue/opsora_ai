
"use client";

import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  CalendarCheck,
  History,
  Info,
  PieChart,
  Sparkles,
  Users,
} from "lucide-react";
import type { DashboardData } from "@/modules/insights/types";
import { brand } from "@/config/brand";
import { GlassCard } from "@/components/ui/GlassCard";
import { Badge, Button, CountUp } from "@/components/ui/primitives";
import {
  CoverageBars,
  HatchedAreaChart,
  OverviewLine,
  RoseShareChart,
} from "@/components/charts/charts";
import { cn } from "@/lib/utils";

const statusTone = {
  "on-time": "green",
  late: "red",
  open: "gold",
  done: "navy",
} as const;

export function CommandCentre({ data }: { data: DashboardData }) {
  const k = data.kpis;

  return (
    <div className="grid grid-cols-12 gap-4">
      {/* Current attendance */}
      <GlassCard
        className="col-span-12 md:col-span-6 xl:col-span-3"
        delay={100}
        bodyClassName="flex flex-col gap-3"
      >
        <div className="glass-strong mt-4 rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-sm text-white/80">
              <span className="grid size-6 place-items-center rounded-full bg-gold-400 text-navy-900">
                <Users size={13} />
              </span>
              {data.headline.label}
            </span>
            <span className="grid size-7 place-items-center rounded-full bg-silk text-navy-900">
              <ArrowUpRight size={14} />
            </span>
          </div>

          <div className="mt-2 font-display text-4xl font-bold tracking-tight">
            <CountUp value={data.headline.value} />
          </div>

          <div className="text-xs text-white/65">
            {data.headline.sub}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="glass-inset rounded-2xl p-3">
            <div className="font-display text-xl font-semibold">
              <CountUp
                value={k[0]?.value ?? 0}
                decimals={1}
                suffix={k[0]?.suffix ?? ""}
              />
            </div>
            <div className="text-xs text-white/65">
              {k[0]?.label ?? "Attendance today"}
            </div>
          </div>

          <div className="rounded-2xl bg-navy-700 p-3 text-silk shadow-[0_12px_24px_-12px_rgba(40,36,95,0.7)]">
            <div className="font-display text-xl font-semibold">
              <CountUp value={k[1]?.value ?? 0} />
            </div>
            <div className="text-xs text-silk/75">
              {k[1]?.label ?? "Late arrivals"}
            </div>
          </div>
        </div>
      </GlassCard>

      {/* Attendance overview */}
      <GlassCard
        className="col-span-12 md:col-span-6 xl:col-span-4"
        delay={200}
        title="Overview"
        icon={<Activity size={15} />}
        action={<Badge tone="gold">Last 7 days</Badge>}
        bodyClassName="min-h-[170px]"
      >
        <div className="grid h-full grid-cols-[1fr_auto] gap-4">
          <OverviewLine
            values={data.trend.map((point) => point.attended)}
            label="7 days"
          />

          <ul className="flex flex-col justify-center gap-3 text-right">
            {k.slice(1).map((kpi) => (
              <li key={kpi.label}>
                <div className="font-display text-lg font-semibold">
                  <CountUp
                    value={kpi.value}
                    decimals={kpi.suffix === "%" ? 1 : 0}
                    suffix={kpi.suffix}
                  />
                </div>
                <div className="text-[11px] text-white/65">
                  {kpi.label}
                </div>
                <div className="text-[10px] text-white/60">
                  {kpi.hint}
                </div>
              </li>
            ))}
          </ul>
        </div>
      </GlassCard>

      {/* Ora brief */}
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
            {data.brief.map((item, index) => (
              <li
                key={item}
                className="glass-strong animate-reveal flex gap-3 rounded-2xl px-3.5 py-2.5"
                style={{ animationDelay: `${700 + index * 120}ms` }}
              >
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-gold-400 shadow-[0_0_10px_#FBAE44]" />
                {item}
              </li>
            ))}
          </ul>

          <div>
            <div className="mb-2 flex items-center justify-between text-xs text-white/65">
              <span>Attendance coverage · 7 days</span>
              <span className="font-semibold text-gold-700">
                Actual
              </span>
            </div>
            <CoverageBars data={data.coverage} />
          </div>
        </div>
      </GlassCard>

      {/* Attendance trend */}
      <GlassCard
        className="col-span-12 xl:col-span-7"
        delay={420}
        title="Attendance statistics"
        icon={<CalendarCheck size={15} />}
        action={<Badge tone="gold">Last 7 days</Badge>}
        bodyClassName="min-h-[250px]"
      >
        <div className="mb-2 flex flex-wrap gap-4 text-xs text-white/80">
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-gold-400" />
            Attended
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full border border-dashed border-white/60" />
            Scheduled
          </span>
          <span className="text-white/65">
            {data.headline.sub}
          </span>
        </div>

        <HatchedAreaChart data={data.trend} />
      </GlassCard>

      {/* Employees by branch */}
      <GlassCard
        className="col-span-12 md:col-span-6 xl:col-span-5"
        delay={520}
        title="Employees by branch"
        icon={<PieChart size={15} />}
        bodyClassName="min-h-[250px]"
      >
        {data.branchShare.length > 0 ? (
          <RoseShareChart data={data.branchShare} />
        ) : (
          <p className="py-12 text-center text-sm text-white/65">
            No branch data available.
          </p>
        )}
      </GlassCard>

      {/* Operational alerts */}
      <GlassCard
        className="col-span-12 md:col-span-6 xl:col-span-4"
        delay={620}
        title="Operational alerts"
        icon={<AlertTriangle size={15} />}
        action={
          <Badge tone="red">
            {data.alerts.filter((alert) => alert.level === "high").length} high
          </Badge>
        }
      >
        {data.alerts.length > 0 ? (
          <ul className="space-y-2.5">
            {data.alerts.map((alert, index) => (
              <li
                key={alert.title}
                className="animate-reveal"
                style={{ animationDelay: `${900 + index * 100}ms` }}
              >
                <Link
                  href={alert.href}
                  className="glass-inset flex items-start gap-3 rounded-2xl p-3 transition hover:bg-white/[0.06]"
                >
                  {alert.level === "info" ? (
                    <Info size={16} className="mt-0.5 text-navy-200" />
                  ) : (
                    <AlertTriangle
                      size={16}
                      className={cn(
                        "mt-0.5",
                        alert.level === "high"
                          ? "text-red-300"
                          : "text-gold-700",
                      )}
                    />
                  )}

                  <span>
                    <span className="block text-sm font-semibold">
                      {alert.title}
                    </span>
                    <span className="block text-xs text-white/65">
                      {alert.detail}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-8 text-center text-sm text-white/65">
            No operational alerts right now.
          </p>
        )}
      </GlassCard>

      {/* Today's clock-in activity */}
      <GlassCard
        className="col-span-12 xl:col-span-8"
        delay={720}
        title="Today's clock-in activity"
        icon={<History size={15} />}
        action={<Badge tone="gold">{data.activity.length} records</Badge>}
      >
        {/* Phones: one compact card per record. Tablet and up: the full table. */}
        <ul className="space-y-2 sm:hidden">
          {data.activity.map((record, index) => (
            <li key={`m-${record.time}-${record.employee}-${index}`} className="glass-inset flex items-center gap-3 rounded-2xl px-3 py-2.5">
              <span className="w-11 shrink-0 text-xs tabular-nums text-white/70">{record.time}</span>
              <span className="min-w-0 flex-1 leading-tight">
                <b className="block truncate text-sm font-medium">{record.employee}</b>
                <span className="block truncate text-xs text-white/70">{record.branch} · {record.action}</span>
              </span>
              <Badge tone={statusTone[record.status]}>{record.status.replace("-", " ")}</Badge>
            </li>
          ))}
          {data.activity.length === 0 && <li className="py-8 text-center text-sm text-white/65">No clock-in activity recorded today.</li>}
        </ul>
        <div className="hidden overflow-x-auto sm:block">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="text-left text-xs text-white/65">
                {["Time", "Employee", "Branch", "Activity", "Status"].map(
                  (heading) => (
                    <th key={heading} className="px-3 pb-2 font-medium">
                      {heading}
                    </th>
                  ),
                )}
              </tr>
            </thead>

            <tbody>
              {data.activity.map((record, index) => (
                <tr
                  key={`${record.time}-${record.employee}-${index}`}
                  className="animate-reveal"
                  style={{ animationDelay: `${1000 + index * 90}ms` }}
                >
                  <td className="glass-inset rounded-l-2xl border-r-0 px-3 py-3 tabular-nums text-white/80">
                    {record.time}
                  </td>
                  <td className="glass-inset border-x-0 px-3 py-3 font-medium">
                    {record.employee}
                  </td>
                  <td className="glass-inset border-x-0 px-3 py-3 text-white/80">
                    {record.branch}
                  </td>
                  <td className="glass-inset border-x-0 px-3 py-3 text-white/80">
                    {record.action}
                  </td>
                  <td className="glass-inset rounded-r-2xl border-l-0 px-3 py-3">
                    <Badge tone={statusTone[record.status]}>
                      {record.status.replace("-", " ")}
                    </Badge>
                  </td>
                </tr>
              ))}

              {data.activity.length === 0 && (
                <tr>
                  <td
                    colSpan={5}
                    className="py-10 text-center text-sm text-white/65"
                  >
                    No clock-in activity recorded today.
                  </td>
                </tr>
              )}
            </tbody>
          </table>

          <style>{`table{border-collapse:separate;border-spacing:0 6px}`}</style>
        </div>
      </GlassCard>
    </div>
  );
}
