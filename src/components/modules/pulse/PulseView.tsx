
"use client";

import { useState } from "react";
import { useServerState } from "@/lib/use-server-state";
import { useRouter } from "next/navigation";
import {
  Award,
  HeartHandshake,
  Inbox,
  MessageSquarePlus,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import type { FeedbackItem, GoalItem, ReviewType, TeamRating } from "@/modules/pulse/demo";
import { GlassCard } from "@/components/ui/GlassCard";
import { Badge, Button } from "@/components/ui/primitives";
import {
  Avatar,
  Field,
  Input,
  Modal,
  Progress,
  Select,
  Stars,
  Stat,
  Tabs,
  Textarea,
  useToast,
  useConfirm,
} from "@/components/ui/kit";
import { OverviewLine } from "@/components/charts/charts";
import { cn } from "@/lib/utils";

type PulseRole = "OWNER" | "ADMIN" | "MANAGER" | "EMPLOYEE";

type Recipient = {
  id: string;
  firstName: string;
  lastName: string;
  jobTitle: string | null;
};

type GoalRecipient = Recipient;

type PulseGoal = GoalItem & {
  employeeId: string;
  employeeName: string;
};
const tabs = [
  { id: "feedback", label: "Recent feedback" },
  { id: "team", label: "Team ratings" },
  { id: "goals", label: "Goals" },
] as const;

type TabId = (typeof tabs)[number]["id"];

const typeTone = {
  Manager: "navy",
  Peer: "navy",
  Self: "navy",
  Recognition: "gold",
} as const;

const defaultForm = {
  to: "",
  type: "Peer" as ReviewType,
  rating: 5,
  good: "",
  better: "",
  cycleId: "",
};

export function PulseView({
  feedback,
  team,
  goals: initialGoals,
  sentiment,
  recipients,
  goalRecipients,
  pulseStats,
  reviewCycles,
  selectedCycleId,
  role,
}: {
  feedback: FeedbackItem[];
  team: TeamRating[];
  goals: PulseGoal[];
  sentiment: number[];
  recipients: Recipient[];
  goalRecipients: GoalRecipient[];
  pulseStats: {
    averageRating: number | null;
    reviewsDone: number;
    recognitions: number;
  } | null;
  reviewCycles: {
    id: string;
    name: string;
    startsAt: string;
    endsAt: string;
    closedAt: string | null;
    isArchived: boolean;
    archivedAt: string | null;
    reviewsCount: number | null;
    employeesReviewed: number | null;
    eligibleEmployees: number | null;
  }[];
  selectedCycleId: string;
  role: PulseRole;
}) {
  const toast = useToast();
  const askConfirm = useConfirm();
  const router = useRouter();

  const [tab, setTab] = useState<TabId>("feedback");
  const [goals, setGoals] = useServerState(initialGoals);
  const [newGoal, setNewGoal] = useState("");
  const [goalEmployeeId, setGoalEmployeeId] = useState(
    goalRecipients[0]?.id ?? "",
  );
  const [savingGoal, setSavingGoal] = useState(false);
  const [goalProgress, setGoalProgress] = useState<Record<string, number>>({});
  const [giving, setGiving] = useState(false);
  const [saving, setSaving] = useState(false);
  const [managingCycles, setManagingCycles] = useState(false);
  const [savingCycle, setSavingCycle] = useState(false);
  const [closingCycleId, setClosingCycleId] = useState<string | null>(null);
  const [archivingCycleId, setArchivingCycleId] = useState<string | null>(null);
  const [cycleName, setCycleName] = useState("");
  const [cycleStart, setCycleStart] = useState("");
  const [cycleEnd, setCycleEnd] = useState("");
  const [form, setForm] = useState(defaultForm);

  const closeCycle = async (cycleId: string) => {
    if (!(await askConfirm({ title: "Close review cycle?", message: "New reviews will no longer be accepted.", confirmLabel: "Close cycle" }))) {
      return;
    }

    setClosingCycleId(cycleId);

    try {
      const response = await fetch(
        `/api/v1/review-cycles/${cycleId}/close`,
        { method: "POST" },
      );

      const result = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(result?.error || "Unable to close review cycle");
      }

      toast("Review cycle closed successfully");
      router.refresh();
    } catch (error) {
      toast(
        error instanceof Error ? error.message : "Unable to close review cycle",
      );
    } finally {
      setClosingCycleId(null);
    }
  };

  const archiveCycle = async (cycleId: string) => {
    if (!(await askConfirm({ title: "Archive review cycle?", message: "Archive this closed review cycle?", confirmLabel: "Archive" }))) {
      return;
    }

    setArchivingCycleId(cycleId);

    try {
      const response = await fetch(
        `/api/v1/review-cycles/${cycleId}/archive`,
        { method: "POST" },
      );

      const result = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(result?.error || "Unable to archive review cycle");
      }

      toast("Review cycle archived successfully");
      router.refresh();
    } catch (error) {
      toast(
        error instanceof Error ? error.message : "Unable to archive review cycle",
      );
    } finally {
      setArchivingCycleId(null);
    }
  };

  const give = async () => {
    if (!form.to || !form.good.trim()) return;

    setSaving(true);

    try {
      const response = await fetch("/api/v1/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          revieweeId: form.to,
          type: form.type.toUpperCase(),
          rating: form.rating,
          strengths: form.good.trim(),
          improvements: form.better.trim() || undefined,
          cycleId: form.cycleId || undefined,
        }),
      });

      const result = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(result?.error || "Unable to submit feedback");
      }

      setGiving(false);
      setForm(defaultForm);

      toast(
        form.type === "Recognition"
          ? "Recognition posted successfully"
          : "Feedback submitted successfully",
      );

      router.refresh();
    } catch (error) {
      toast(
        error instanceof Error
          ? error.message
          : "Unable to submit feedback",
      );
    } finally {
      setSaving(false);
    }
  };

  const createCycle = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (!cycleName.trim() || !cycleStart || !cycleEnd) {
      toast("Please complete all review cycle fields");
      return;
    }

    if (cycleEnd <= cycleStart) {
      toast("End date must be after start date");
      return;
    }

    setSavingCycle(true);

    try {
      const response = await fetch("/api/v1/review-cycles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: cycleName.trim(),
          startsAt: new Date(`${cycleStart}T00:00:00`).toISOString(),
          endsAt: new Date(`${cycleEnd}T23:59:59`).toISOString(),
        }),
      });

      const result = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(result?.error || "Unable to create review cycle");
      }

      setCycleName("");
      setCycleStart("");
      setCycleEnd("");
      setManagingCycles(false);
      toast("Review cycle created successfully");
      router.refresh();
    } catch (error) {
      toast(
        error instanceof Error
          ? error.message
          : "Unable to create review cycle",
      );
    } finally {
      setSavingCycle(false);
    }
  };

  const addGoal = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (!newGoal.trim() || !goalEmployeeId) {
      toast("Please enter a goal and select an employee");
      return;
    }

    setSavingGoal(true);

    try {
      const response = await fetch("/api/v1/goals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          employeeId: goalEmployeeId,
          title: newGoal.trim(),
        }),
      });

      const result = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(result?.error || "Unable to create goal");
      }

      setNewGoal("");
      toast("Goal created successfully");
      router.refresh();
    } catch (error) {
      toast(
        error instanceof Error ? error.message : "Unable to create goal",
      );
    } finally {
      setSavingGoal(false);
    }
  };
  const updateGoalProgress = async (goalId: string, progress: number) => {
    setSavingGoal(true);

    try {
      const response = await fetch(`/api/v1/goals/${goalId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ progress }),
      });

      const result = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(result?.error || "Unable to update goal progress");
      }

      toast("Goal progress updated");
      router.refresh();
    } catch (error) {
      toast(
        error instanceof Error
          ? error.message
          : "Unable to update goal progress",
      );
    } finally {
      setSavingGoal(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          tabs={role === "EMPLOYEE" ? tabs.filter((item) => item.id !== "team") : tabs}
          value={tab}
          onChange={setTab}
        />
        <div className="flex gap-2">
          {(role === "OWNER" || role === "ADMIN") && (
            <Button onClick={() => setManagingCycles(true)}>
              Start review cycle
            </Button>
          )}
          <Button
            variant="glass"
            className="!bg-silk !text-navy-900"
            onClick={() => setGiving(true)}
          >
            <MessageSquarePlus size={15} /> Give feedback
          </Button>
        </div>
      </div>

      {role !== "EMPLOYEE" && pulseStats && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Stat
            label="Average rating"
            value={
              pulseStats.averageRating === null
                ? "—"
                : `${pulseStats.averageRating.toFixed(1)} ★`
            }
            hint="This quarter"
            delay={50}
          />

          <Stat
            label="Reviews received"
            value={pulseStats.reviewsDone}
            hint="This quarter"
            tone="gold"
            delay={100}
          />

          <Stat
            label="Recognitions"
            value={pulseStats.recognitions}
            hint="This month"
            tone="good"
            delay={150}
          />
        </div>
      )}

      <div className="grid grid-cols-12 gap-4">
        <div className="col-span-12 xl:col-span-8">
          {tab === "feedback" && (
            <div className="space-y-4">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-white">Review feedback</h3>
                  <p className="text-xs text-white/65">
                    Filter submitted feedback by review cycle.
                  </p>
                </div>

                <Select
                  value={selectedCycleId}
                  onChange={(event) => {
                    const value = event.target.value;
                    router.push(
                      value
                        ? `/pulse?cycleId=${encodeURIComponent(value)}`
                        : "/pulse",
                    );
                  }}
                  className="w-full sm:w-64"
                >
                  <option value="">All review cycles</option>
                  {reviewCycles.map((cycle) => (
                    <option key={cycle.id} value={cycle.id}>
                      {cycle.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                {feedback.length === 0 && (
                  <GlassCard className="md:col-span-2">
                    <p className="text-sm text-white/70">
                      No feedback available yet.
                    </p>
                  </GlassCard>
                )}

                {feedback.map((f, i) => (
                  <GlassCard
                    key={f.id}
                    delay={100 + i * 70}
                    className={cn(
                      f.type === "Recognition" && "!border-gold-400/50",
                    )}
                    bodyClassName="space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <Avatar name={f.to} size={36} />
                        <div className="leading-tight">
                          <b className="text-sm">{f.to}</b>
                          <p className="text-xs text-white/65">
                            from {f.from} · {f.when}
                          </p>
                        </div>
                      </div>
                      <Badge tone={typeTone[f.type]}>
                        {f.type === "Recognition" && <Award size={11} />}
                        {f.type}
                      </Badge>
                    </div>
                    <Stars value={f.rating} size={14} />
                    <p className="text-sm">
                      <span className="text-emerald-300">Went well:</span>{" "}
                      <span className="text-white/90">{f.good}</span>
                    </p>
                    {f.better && (
                      <p className="text-sm">
                        <span className="text-gold-700">To improve:</span>{" "}
                        <span className="text-white/90">{f.better}</span>
                      </p>
                    )}
                  </GlassCard>
                ))}
              </div>
            </div>
          )}

          {tab === "team" && role !== "EMPLOYEE" && (
            <GlassCard
              title="Team ratings"
              icon={<HeartHandshake size={15} />}
              delay={80}
            >
              {/* Phones: one card per employee instead of a sideways-scrolling table. */}
              <ul className="space-y-2 sm:hidden">
                {team.map((t) => (
                  <li
                    key={t.employeeId}
                    className="rounded-2xl border border-white/[0.08] bg-silk/70 p-3"
                  >
                    <div className="flex items-center gap-2.5">
                      <Avatar name={t.name} size={32} />
                      <span className="min-w-0 flex-1 leading-tight">
                        <b className="block truncate">{t.name}</b>
                        <span className="block truncate text-xs text-white/70">{t.role}</span>
                      </span>
                      {t.trend === null ? (
                        <span className="text-xs text-white/60">—</span>
                      ) : t.trend > 0 ? (
                        <span className="flex items-center gap-1 text-xs text-emerald-300">
                          <TrendingUp size={13} />+{t.trend.toFixed(1)}
                        </span>
                      ) : t.trend < 0 ? (
                        <span className="flex items-center gap-1 text-xs text-red-300">
                          <TrendingDown size={13} />
                          {t.trend.toFixed(1)}
                        </span>
                      ) : (
                        <span className="text-xs text-white/65">0.0</span>
                      )}
                    </div>
                    <div className="mt-2.5 flex items-center justify-between border-t border-white/[0.06] pt-2.5 text-xs">
                      {t.avg === null ? (
                        <span className="text-white/60">Not rated</span>
                      ) : (
                        <span className="flex items-center gap-2">
                          <Stars value={Math.round(t.avg)} size={12} />
                          <b className="text-sm">{t.avg.toFixed(1)}</b>
                        </span>
                      )}
                      <span className="tabular-nums text-white/70">
                        {t.reviews} {t.reviews === 1 ? "review" : "reviews"}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
              <div className="hidden overflow-x-auto sm:block">
                <table className="w-full min-w-[520px] text-sm">
                  <thead>
                    <tr className="text-left text-xs text-white/65">
                      {["Employee", "Role", "Average", "Reviews", "Trend"].map(
                        (h) => (
                          <th key={h} className="px-3 pb-2 font-medium">
                            {h}
                          </th>
                        ),
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {team.map((t) => (
                      <tr
                        key={t.employeeId}
                        className="border-t border-white/[0.06]"
                      >
                        <td className="px-3 py-2.5">
                          <span className="flex items-center gap-2">
                            <Avatar name={t.name} size={28} />
                            {t.name}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-white/80">{t.role}</td>
                        <td className="px-3 py-2.5">
                          {t.avg === null ? (
                            <span className="text-white/60">Not rated</span>
                          ) : (
                            <span className="flex items-center gap-2">
                              <Stars value={Math.round(t.avg)} size={12} />
                              <b>{t.avg.toFixed(1)}</b>
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 tabular-nums">{t.reviews}</td>
                        <td className="px-3 py-2.5">
                          {t.trend === null ? (
                            <span className="text-white/60">—</span>
                          ) : t.trend > 0 ? (
                            <span className="flex items-center gap-1 text-emerald-300">
                              <TrendingUp size={14} />+{t.trend.toFixed(1)}
                            </span>
                          ) : t.trend < 0 ? (
                            <span className="flex items-center gap-1 text-red-300">
                              <TrendingDown size={14} />
                              {t.trend.toFixed(1)}
                            </span>
                          ) : (
                            <span className="text-white/65">0.0</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </GlassCard>
          )}

          {tab === "goals" && (
            <GlassCard
              title={role === "EMPLOYEE" ? "My goals" : "Team goals"}
              icon={<Target size={15} />}
              delay={80}
              bodyClassName="space-y-4"
            >
              {goals.map((g) => (
                <div key={g.id} className="glass-inset rounded-2xl p-4">
                  <div className="flex flex-wrap justify-between gap-2 text-sm">
                    <div>
                      <b>{g.title}</b>
                      {role !== "EMPLOYEE" && (
                        <p className="mt-1 text-xs text-white/65">
                          {g.employeeName}
                        </p>
                      )}
                    </div>
                    <span className="text-white/65">Due {g.due}</span>
                  </div>

                  <div className="mt-3 flex items-center gap-3">
                    <Progress
                      value={goalProgress[g.id] ?? g.progress}
                      className="flex-1"
                    />
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={10}
                      value={goalProgress[g.id] ?? g.progress}
                      disabled={savingGoal}
                      aria-label={`Progress for ${g.title}`}
                      onChange={(e) =>
                        setGoalProgress((current) => ({
                          ...current,
                          [g.id]: Number(e.target.value),
                        }))
                      }
                      onMouseUp={() =>
                        updateGoalProgress(
                          g.id,
                          goalProgress[g.id] ?? g.progress,
                        )
                      }
                      onTouchEnd={() =>
                        updateGoalProgress(
                          g.id,
                          goalProgress[g.id] ?? g.progress,
                        )
                      }
                      className="w-32 accent-[#FBAE44]"
                    />
                    <b className="w-10 text-right text-sm">
                      {goalProgress[g.id] ?? g.progress}%
                    </b>
                  </div>
                </div>
              ))}

              {goals.length === 0 && (
                <p className="py-4 text-center text-sm text-white/65">
                  No goals have been created yet.
                </p>
              )}

              <form className="space-y-3" onSubmit={addGoal}>
                {role !== "EMPLOYEE" && (
                  <Field label="Assign goal to">
                    <Select
                      value={goalEmployeeId}
                      onChange={(e) => setGoalEmployeeId(e.target.value)}
                    >
                      {goalRecipients.map((employee) => (
                        <option key={employee.id} value={employee.id}>
                          {employee.firstName} {employee.lastName}
                        </option>
                      ))}
                    </Select>
                  </Field>
                )}

                <div className="flex gap-2">
                  <Input
                    aria-label="New goal"
                    placeholder="Add a goal…"
                    value={newGoal}
                    onChange={(e) => setNewGoal(e.target.value)}
                  />
                  <Button
                    variant="gold"
                    type="submit"
                    disabled={savingGoal || !newGoal.trim() || !goalEmployeeId}
                  >
                    {savingGoal ? "Saving..." : "Add"}
                  </Button>
                </div>
              </form>
            </GlassCard>
          )}
        </div>

        <div className="col-span-12 grid gap-4 md:grid-cols-2 xl:col-span-4 xl:grid-cols-1 xl:content-start">
          <GlassCard
            title="Review cycles"
            icon={<Target size={15} />}
            delay={120}
            bodyClassName="space-y-3"
          >
            {reviewCycles.length === 0 ? (
              <p className="text-sm text-white/65">
                No review cycles created yet.
              </p>
            ) : (
              reviewCycles.map((cycle) => {
                const now = new Date();
                const startsAt = new Date(cycle.startsAt);
                const endsAt = new Date(cycle.endsAt);

                const status = cycle.isArchived
                  ? "Archived"
                  : cycle.closedAt
                    ? "Closed"
                    : now < startsAt
                      ? "Upcoming"
                      : now > endsAt
                        ? "Completed"
                        : "Active";

                return (
                  <div
                    key={cycle.id}
                    className="glass-inset rounded-xl p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <b className="text-sm">{cycle.name}</b>
                      <Badge
                        tone={
                          status === "Active"
                            ? "green"
                            : status === "Upcoming"
                              ? "gold"
                              : "navy"
                        }
                      >
                        {status}
                      </Badge>
                    </div>

                    <p className="mt-2 text-xs text-white/65">
                      {startsAt.toLocaleDateString()} – {endsAt.toLocaleDateString()}
                    </p>

                    {cycle.reviewsCount !== null &&
                      cycle.employeesReviewed !== null &&
                      cycle.eligibleEmployees !== null && (
                        <div className="mt-3 space-y-2">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-white/80">
                              {cycle.reviewsCount} submitted reviews
                            </span>
                            <span className="text-white/80">
                              {cycle.employeesReviewed}/{cycle.eligibleEmployees} employees reviewed
                            </span>
                          </div>

                          <div className="h-2 overflow-hidden rounded-full bg-white/10">
                            <div
                              className="h-full rounded-full bg-gold-400 transition-all"
                              style={{
                                width: `${cycle.eligibleEmployees > 0
                                  ? Math.min(
                                    100,
                                    (cycle.employeesReviewed / cycle.eligibleEmployees) * 100,
                                  )
                                  : 0
                                  }%`,
                              }}
                            />
                          </div>

                          <p className="text-right text-[11px] text-white/65">
                            {cycle.eligibleEmployees > 0
                              ? `${Math.round(
                                (cycle.employeesReviewed / cycle.eligibleEmployees) * 100,
                              )}% employee participation`
                              : "No eligible employees"}
                          </p>
                        </div>
                      )}
                    {(role === "OWNER" || role === "ADMIN") && (
                      <div className="mt-3 flex justify-end gap-2">
                        {status === "Completed" && !cycle.closedAt && !cycle.isArchived && (
                          <Button
                            variant="gold"
                            className="px-3 py-1.5 text-xs"
                            disabled={closingCycleId === cycle.id}
                            onClick={() => closeCycle(cycle.id)}
                          >
                            {closingCycleId === cycle.id
                              ? "Closing..."
                              : "Close cycle"}
                          </Button>
                        )}

                        {cycle.closedAt && !cycle.isArchived && (
                          <Button
                            variant="gold"
                            className="px-3 py-1.5 text-xs"
                            disabled={archivingCycleId === cycle.id}
                            onClick={() => archiveCycle(cycle.id)}
                          >
                            {archivingCycleId === cycle.id
                              ? "Archiving..."
                              : "Archive cycle"}
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </GlassCard>
          {role !== "EMPLOYEE" && (
            <GlassCard
              title="Ora · team sentiment"
              icon={<Sparkles size={15} />}
              delay={160}
              className="!border-gold-400/40"
            >
              <div className="h-28">
                <OverviewLine
                  values={sentiment}
                  label={`${sentiment.at(-1)}`}
                  height={120}
                />
              </div>
              <p className="mt-2 text-sm text-white/90">
                Sentiment analytics will appear when real pulse data is available.
              </p>
            </GlassCard>
          )}

          <GlassCard
            title="Confidential channel"
            icon={<Inbox size={15} />}
            delay={220}
          >
            <p className="text-sm text-white/80">
              Anonymous suggestions and complaints go only to the company&apos;s
              inquiry committee.
            </p>
            <Button
              className="mt-3 px-3 py-1.5 text-xs"
              onClick={() => toast("Suggestion box is not available yet")}
            >
              Open suggestion box
            </Button>
          </GlassCard>
        </div>
      </div>

      <Modal open={giving} onClose={() => !saving && setGiving(false)} title="Give feedback">
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void give();
          }}
        >
          <Field label="Who is this for?">
            <Select
              required
              value={form.to}
              onChange={(e) => setForm({ ...form, to: e.target.value })}
            >
              <option value="">Select a colleague</option>
              {recipients.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.firstName} {person.lastName}
                  {person.jobTitle ? ` · ${person.jobTitle}` : ""}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Type">
            <Select
              value={form.type}
              onChange={(e) =>
                setForm({
                  ...form,
                  type: e.target.value as ReviewType,
                })
              }
            >
              {role !== "EMPLOYEE" && (
                <option value="Manager">Manager review</option>
              )}
              <option value="Peer">Peer feedback</option>
              <option value="Recognition">Recognition / shout-out</option>
            </Select>
          </Field>

          {reviewCycles.filter(
            (cycle) =>
              new Date(cycle.startsAt) <= new Date() &&
              new Date(cycle.endsAt) >= new Date(),
          ).length > 0 && (
              <Field label="Review cycle (optional)">
                <Select
                  value={form.cycleId}
                  onChange={(e) =>
                    setForm({ ...form, cycleId: e.target.value })
                  }
                >
                  <option value="">No review cycle</option>
                  {reviewCycles
                    .filter(
                      (cycle) =>
                        new Date(cycle.startsAt) <= new Date() &&
                        new Date(cycle.endsAt) >= new Date(),
                    )
                    .map((cycle) => (
                      <option key={cycle.id} value={cycle.id}>
                        {cycle.name}
                      </option>
                    ))}
                </Select>
              </Field>
            )}

          <Field label="Rating">
            <Stars
              value={form.rating}
              onChange={(rating) => setForm({ ...form, rating })}
            />
          </Field>

          <Field label="What went well">
            <Textarea
              required
              value={form.good}
              onChange={(e) => setForm({ ...form, good: e.target.value })}
            />
          </Field>

          {form.type !== "Recognition" && (
            <Field label="What could be better">
              <Textarea
                value={form.better}
                onChange={(e) => setForm({ ...form, better: e.target.value })}
              />
            </Field>
          )}

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              disabled={saving}
              onClick={() => setGiving(false)}
            >
              Cancel
            </Button>
            <Button variant="gold" type="submit" disabled={saving}>
              {saving ? "Sending..." : "Send"}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={managingCycles}
        onClose={() => !savingCycle && setManagingCycles(false)}
        title="Start review cycle"
      >
        <form className="space-y-3" onSubmit={createCycle}>
          <Field label="Cycle name">
            <Input
              required
              value={cycleName}
              onChange={(e) => setCycleName(e.target.value)}
              placeholder="e.g. 2026-Q4 Performance Review"
            />
          </Field>

          <Field label="Start date">
            <Input
              required
              type="date"
              value={cycleStart}
              onChange={(e) => setCycleStart(e.target.value)}
            />
          </Field>

          <Field label="End date">
            <Input
              required
              type="date"
              value={cycleEnd}
              onChange={(e) => setCycleEnd(e.target.value)}
            />
          </Field>

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              disabled={savingCycle}
              onClick={() => setManagingCycles(false)}
            >
              Cancel
            </Button>
            <Button variant="gold" type="submit" disabled={savingCycle}>
              {savingCycle ? "Creating..." : "Create cycle"}
            </Button>
          </div>
        </form>
      </Modal>

    </div>
  );
}
