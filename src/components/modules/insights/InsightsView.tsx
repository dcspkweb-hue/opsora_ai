
"use client";

import { useState } from "react";
import { BarChart3, Download, Sparkles, Trophy } from "lucide-react";
import type { DashboardData } from "@/modules/insights/types";
import { GlassCard } from "@/components/ui/GlassCard";
import { Badge, Button } from "@/components/ui/primitives";
import { Stat, useToast } from "@/components/ui/kit";
import { HatchedAreaChart } from "@/components/charts/charts";

export function InsightsView({ data }: { data: DashboardData }) {
  const toast = useToast();
  const [q, setQ] = useState("");
  const [answer, setAnswer] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const ask = async (question: string) => {
    if (!question.trim()) return;

    setBusy(true);
    setAnswer(null);

    try {
      const response = await fetch("/api/v1/ai/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        // A one-off question: no earlier chat as context.
        body: JSON.stringify({ message: question, since: Date.now() }),
      });

      const result = await response.json();
      setAnswer(response.ok ? result.answer : result.error);
    } catch {
      setAnswer("Couldn't reach Ora. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const exportCsv = () => {
    const rows = [
      ["Branch", "Active employees"],
      ...data.branchShare.map((branch) => [
        branch.name,
        String(branch.value),
      ]),
    ];

    const csv = rows
      .map((row) =>
        row.map((value) => `"${value.replace(/"/g, '""')}"`).join(","),
      )
      .join("\n");

    const blob = new Blob([csv], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "opsora-branch-report.csv";
    link.click();

    URL.revokeObjectURL(url);
    toast("Report downloaded");
  };

  const totalEmployees = data.branchShare.reduce(
    (total, branch) => total + branch.value,
    0,
  );

  const stats = [
    {
      label: "Active employees",
      value: String(totalEmployees),
      hint: `${data.branchShare.length} visible branches`,
    },
    {
      label: "Clocked in",
      value: String(data.headline.value),
      hint: "Employees at work right now",
    },
    {
      label: "Attendance today",
      value: `${data.kpis[0]?.value ?? 0}%`,
      hint: data.kpis[0]?.hint ?? "No attendance data",
    },
    {
      label: "Late arrivals",
      value: String(data.kpis[1]?.value ?? 0),
      hint: data.kpis[1]?.hint ?? "Recorded today",
    },
    {
      label: "Open shifts",
      value: String(data.kpis[2]?.value ?? 0),
      hint: data.kpis[2]?.hint ?? "Upcoming shifts",
    },
    {
      label: "Training complete",
      value: `${data.kpis[3]?.value ?? 0}%`,
      hint: data.kpis[3]?.hint ?? "Recorded enrolments",
    },
  ];

  return (
    <div className="space-y-4">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          ask(q);
        }}
        className="glass flex items-center gap-3 rounded-full !border-gold-400/50 p-1.5 pl-5 animate-reveal"
      >
        <Sparkles size={18} className="shrink-0 text-gold-700" />

        <input
          value={q}
          onChange={(event) => setQ(event.target.value)}
          aria-label="Ask a question about your data"
          placeholder="Ask Ora about attendance, shifts, training or branches..."
          className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-white/60"
        />

        <Button variant="gold" disabled={busy}>
          {busy ? "Thinking…" : "Ask Ora"}
        </Button>
      </form>

      {answer && (
        <div className="glass-strong whitespace-pre-line rounded-3xl p-4 text-sm animate-reveal">
          <span className="mr-2 font-semibold text-gold-700">Ora:</span>
          {answer}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {stats.map((stat, index) => (
          <Stat
            key={stat.label}
            label={stat.label}
            value={stat.value}
            hint={stat.hint}
            delay={50 + index * 50}
          />
        ))}
      </div>

      <div className="grid grid-cols-12 gap-4">
        <GlassCard
          className="col-span-12 xl:col-span-8"
          delay={150}
          title="Attendance trend · Last 7 days"
          icon={<BarChart3 size={15} />}
          action={
            <button
              onClick={exportCsv}
              className="glass-strong grid size-8 place-items-center rounded-full"
              aria-label="Export branch employee report"
            >
              <Download size={14} />
            </button>
          }
        >
          <HatchedAreaChart data={data.trend} />
        </GlassCard>

        <GlassCard
          className="col-span-12 xl:col-span-4"
          delay={220}
          title="Employees by branch"
          icon={<Trophy size={15} />}
          action={<Badge tone="navy">Active headcount</Badge>}
        >
          {data.branchShare.length > 0 ? (
            <ol className="space-y-3">
              {[...data.branchShare]
                .sort((a, b) => b.value - a.value)
                .map((branch, index) => {
                  const share =
                    totalEmployees > 0
                      ? (branch.value / totalEmployees) * 100
                      : 0;

                  return (
                    <li
                      key={branch.name}
                      className="flex items-center gap-3 text-sm"
                    >
                      <span
                        className={`grid size-6 place-items-center rounded-full text-xs font-bold ${index === 0
                            ? "bg-gold-400 text-navy-900"
                            : "bg-white/10"
                          }`}
                      >
                        {index + 1}
                      </span>

                      <span className="w-28 truncate">{branch.name}</span>

                      <span className="glass-inset h-2 flex-1 overflow-hidden rounded-full">
                        <span
                          className="block h-full rounded-full bg-gold-400"
                          style={{ width: `${share}%` }}
                        />
                      </span>

                      <b className="w-8 text-right tabular-nums">
                        {branch.value}
                      </b>
                    </li>
                  );
                })}
            </ol>
          ) : (
            <p className="py-6 text-center text-sm text-white/65">
              No branch employee data available.
            </p>
          )}
        </GlassCard>

        <GlassCard
          className="col-span-12 md:col-span-6"
          delay={280}
          title="Attendance coverage"
          icon={<BarChart3 size={15} />}
        >
          <div className="space-y-3">
            {data.coverage.map((point, index) => (
              <div key={`${point.label}-${index}`}>
                <div className="mb-1 flex justify-between text-xs">
                  <span className="text-white/80">{point.label}</span>
                  <span className="tabular-nums">{point.value}%</span>
                </div>

                <div className="glass-inset h-2 overflow-hidden rounded-full">
                  <div
                    className="h-full rounded-full bg-gold-400"
                    style={{ width: `${Math.min(point.value, 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </GlassCard>

        <GlassCard
          className="col-span-12 md:col-span-6 !border-gold-400/40"
          delay={340}
          title="Ora operational brief"
          icon={<Sparkles size={15} />}
        >
          {data.brief.length > 0 ? (
            <ul className="space-y-3 text-sm text-white/90">
              {data.brief.map((item, index) => (
                <li key={index}>• {item}</li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-white/65">
              No operational summary is available.
            </p>
          )}
        </GlassCard>

        <GlassCard
          className="col-span-12"
          delay={400}
          title="Today's attendance activity"
        >
          {data.activity.length > 0 ? (
            <>
            {/* Phones: one card per clock-in instead of a sideways-scrolling table. */}
            <ul className="space-y-2 sm:hidden">
              {data.activity.map((record, index) => (
                <li
                  key={`${record.employee}-${record.time}-${index}`}
                  className="rounded-2xl border border-white/[0.08] bg-silk/70 p-3"
                >
                  <div className="flex items-center justify-between gap-3">
                    <b className="min-w-0 truncate">{record.employee}</b>
                    <Badge tone={record.status === "late" ? "red" : "green"}>
                      {record.status === "late" ? "Late" : "On time"}
                    </Badge>
                  </div>
                  <p className="mt-1 flex flex-wrap gap-x-2 text-xs text-white/70">
                    <span className="tabular-nums font-medium text-white/90">{record.time}</span>
                    <span>·</span>
                    <span>{record.action}</span>
                    <span>·</span>
                    <span>{record.branch}</span>
                  </p>
                </li>
              ))}
            </ul>
            <div className="hidden overflow-x-auto sm:block">
              <table className="w-full min-w-[560px] text-sm">
                <thead>
                  <tr className="text-left text-xs text-white/65">
                    {[
                      "Time",
                      "Employee",
                      "Branch",
                      "Activity",
                      "Status",
                    ].map((heading) => (
                      <th
                        key={heading}
                        className="px-3 pb-3 font-medium"
                      >
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody>
                  {data.activity.map((record, index) => (
                    <tr
                      key={`${record.employee}-${record.time}-${index}`}
                      className="border-t border-white/[0.06]"
                    >
                      <td className="px-3 py-3 tabular-nums">
                        {record.time}
                      </td>
                      <td className="px-3 py-3 font-medium">
                        {record.employee}
                      </td>
                      <td className="px-3 py-3 text-white/80">
                        {record.branch}
                      </td>
                      <td className="px-3 py-3 text-white/80">
                        {record.action}
                      </td>
                      <td className="px-3 py-3">
                        <Badge
                          tone={
                            record.status === "late" ? "red" : "green"
                          }
                        >
                          {record.status === "late" ? "Late" : "On time"}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            </>
          ) : (
            <p className="py-6 text-center text-sm text-white/65">
              No clock-ins recorded today.
            </p>
          )}
        </GlassCard>
      </div>
    </div>
  );
}
