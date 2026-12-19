"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarPlus, ChevronLeft, ChevronRight, Fingerprint, MapPin, Repeat, ShieldCheck, Sparkles, Users } from "lucide-react";
import type { RosterShift, ShiftKind, ShiftsBoard } from "@/modules/shifts/types";
import { GlassCard } from "@/components/ui/GlassCard";
import { Badge, Button } from "@/components/ui/primitives";
import { Avatar, Field, Input, Modal, Select, Stat, Tabs, useToast } from "@/components/ui/kit";
import { cn } from "@/lib/utils";

const kindStyle: Record<ShiftKind, string> = {
  day: "bg-white/[0.12] text-white",
  evening: "bg-navy-400/40 text-white",
  night: "bg-navy-900/70 text-navy-100",
};
const tabs = [
  { id: "roster", label: "Weekly roster" },
  { id: "attendance", label: "Today's attendance" },
  { id: "open", label: "Open shifts" },
  { id: "swaps", label: "Swap requests" },
] as const;
type TabId = (typeof tabs)[number]["id"];

/** `canManage`: managers and above build and fill shifts; employees only see their roster and clock in. */
export function ShiftsView({ data, canSelfClockIn, canManage }: { data: ShiftsBoard; canSelfClockIn: boolean; canManage: boolean }) {
  const toast = useToast();
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [assigningShiftId, setAssigningShiftId] = useState<string | null>(null);
  const [attendanceSaving, setAttendanceSaving] = useState(false);
  const [tab, setTab] = useState<TabId>("roster");
  const [branch, setBranch] = useState("All branches");
  const [shifts, setShifts] = useState<RosterShift[]>(data.shifts);
  const [prevDataShifts, setPrevDataShifts] = useState(data.shifts);
  const [week, setWeek] = useState(0);
  const [draft, setDraft] = useState<Partial<RosterShift> | null>(null);

  // When a biometric device clocks the employee in or out, the live refresh
  // brings the new state; say so once, so nobody presses the button twice.
  const ownAction = useRef(false);
  const seenAttendance = useRef(data.myAttendance?.id ?? null);
  const currentAttendance = data.myAttendance?.id ?? null;
  const currentSource = data.myAttendance?.source;
  const currentClockIn = data.myAttendance?.clockIn;
  useEffect(() => {
    if (currentAttendance === seenAttendance.current) return;
    seenAttendance.current = currentAttendance;
    if (ownAction.current) {
      ownAction.current = false;
      return;
    }
    if (!canSelfClockIn) return;
    toast(
      currentAttendance
        ? currentSource === "biometric"
          ? `Clocked in by the biometric device at ${currentClockIn}.`
          : "You are clocked in."
        : "You are clocked out.",
    );
  }, [currentAttendance, currentSource, currentClockIn, canSelfClockIn, toast]);

  if (data.shifts !== prevDataShifts) {
    setPrevDataShifts(data.shifts);
    setShifts(data.shifts);
  }

  const open = shifts.filter((s) => !s.employeeId);
  const employees = data.employees.filter((e) => branch === "All branches" || e.branch === branch);
  const visibleOpen = open.filter((s) => branch === "All branches" || s.branch === branch);
  const draftLocation = data.locations.find(
    (location) => location.name === draft?.branch,
  );

  const draftEmployees = data.employees.filter(
    (employee) => employee.locationId === draftLocation?.id,
  );
  const cell = (empId: string | null, day: number) => shifts.filter((s) => s.employeeId === empId && s.day === day && (empId || branch === "All branches" || s.branch === branch));

  // const assign = (shiftId: string, employeeId: string) => {
  //   setShifts((all) => all.map((s) => (s.id === shiftId ? { ...s, employeeId } : s)));
  //   toast(`Shift assigned to ${data.employees.find((e) => e.id === employeeId)?.name}`);
  // };

  const assign = async (shiftId: string, employeeId: string) => {
    if (assigningShiftId) return;

    setAssigningShiftId(shiftId);

    try {
      const response = await fetch(`/api/v1/shifts/${shiftId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ employeeId }),
      });

      const result = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(result?.error || "Could not assign shift.");
      }

      toast("Shift assigned successfully.");
      router.refresh();
    } catch (error) {
      toast(
        error instanceof Error
          ? error.message
          : "Could not assign shift.",
      );
    } finally {
      setAssigningShiftId(null);
    }
  };

  const handleAttendanceAction = async () => {
    if (attendanceSaving || !canSelfClockIn) return;

    setAttendanceSaving(true);

    const action = data.myAttendance ? "clock-out" : "clock-in";

    try {
      const response = await fetch(`/api/v1/attendance/${action}`, {
        method: "POST",
      });

      const result = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          result?.error || `Could not ${action === "clock-in" ? "clock in" : "clock out"}.`,
        );
      }

      toast(action === "clock-in" ? "You are clocked in." : "You are clocked out.");
      ownAction.current = true;
      router.refresh();
    } catch (error) {
      toast(
        error instanceof Error
          ? error.message
          : "Attendance action failed.",
      );
    } finally {
      setAttendanceSaving(false);
    }
  };

  const save = async () => {
    if (saving || !draft?.branch || draft.day == null) return;

    const location = data.locations.find(
      (item) => item.name === draft.branch,
    );

    if (!location) {
      toast("Please select a valid branch.");
      return;
    }

    const start = draft.start ?? "10:00";
    const end = draft.end ?? "18:00";

    if (start === end) {
      toast("Start and end times cannot be the same.");
      return;
    }

    // Convert the selected roster day into a calendar date.
    const shiftDate = new Date(`${data.weekStart}T00:00:00.000Z`);
    shiftDate.setUTCDate(shiftDate.getUTCDate() + draft.day);
    const dateString = shiftDate.toISOString().slice(0, 10);

    // Shift times are entered in Pakistan time (UTC+5).
    const startsAt = new Date(`${dateString}T${start}:00+05:00`);

    let endDateString = dateString;

    // If the end time is earlier, the shift finishes the next day.
    if (end < start) {
      shiftDate.setUTCDate(shiftDate.getUTCDate() + 1);
      endDateString = shiftDate.toISOString().slice(0, 10);
    }

    const endsAt = new Date(`${endDateString}T${end}:00+05:00`);

    setSaving(true);

    try {
      const response = await fetch("/api/v1/shifts", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          locationId: location.id,
          employeeId: draft.employeeId ?? null,
          role: draft.role?.trim() || "Staff",
          startsAt: startsAt.toISOString(),
          endsAt: endsAt.toISOString(),
        }),
      });

      const result = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(result?.error || "Could not create shift.");
      }

      setDraft(null);
      toast(draft.employeeId ? "Shift added to the roster" : "Open shift created");

      router.refresh();
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not create shift.");
    } finally {
      setSaving(false);
    }
  };
  // const save = () => {
  //   if (!draft?.branch || draft.day == null) return;
  //   const location = data.locations.find((item) => item.name === draft.branch);

  //   if (!location) {
  //     toast("Please select a valid branch.");
  //     return;
  //   }
  //   const s: RosterShift = { id: `n${Date.now()}`, employeeId: draft.employeeId ?? null, locationId: location.id, day: draft.day, start: draft.start ?? "10:00", end: draft.end ?? "18:00", kind: (draft.start ?? "10:00") >= "16:00" ? "evening" : "day", branch: draft.branch, role: draft.role ?? "Staff" };
  //   setShifts((all) => [...all, s]);
  //   setDraft(null);
  //   toast(s.employeeId ? "Shift added to the roster" : "Open shift created");
  // };

  const kpis = { ...data.kpis, openShifts: open.length };
  // Ora's pick: the best-rated person with no shift that day (demo logic; the real Roster Agent also checks skills, leave and overtime).
  const suggestion = visibleOpen[0];
  const freeEmployee = suggestion ? data.employees.find((e) => !shifts.some((s) => s.employeeId === e.id && s.day === suggestion.day)) : undefined;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs tabs={tabs.filter((t) => canManage || t.id !== "swaps").map((t) => (t.id === "open" ? { ...t, count: open.length } : t.id === "swaps" ? { ...t, count: data.swaps.length } : t))} value={tab} onChange={setTab} />
        {canManage && (
        <div className="flex flex-wrap gap-2">
          <Button
            onClick={async () => {
              try {
                const res = await fetch("/api/v1/shifts/publish-week", { method: "POST" });
                const body = await res.json();
                if (!res.ok) throw new Error(body?.error ?? "Failed to publish week");
                toast(`Published week · ${body.createdCount ?? 0} shift(s) created`);
                window.location.reload();
              } catch (err) {
                toast(err instanceof Error ? err.message : "Failed to publish week");
              }
            }}
          >
            Publish week
          </Button>
          <Button
            variant="gold"
            onClick={async () => {
              try {
                const res = await fetch("/api/v1/shifts/auto-schedule", { method: "POST" });
                const body = await res.json();
                if (!res.ok) throw new Error(body?.error ?? "Failed to auto-schedule");
                toast(`Auto-scheduled · ${body.createdCount ?? 0} created, ${body.assignedOpenCount ?? 0} open shift(s) assigned`);
                window.location.reload();
              } catch (err) {
                toast(err instanceof Error ? err.message : "Failed to auto-schedule");
              }
            }}
          >
            <Sparkles size={15} /> Auto-schedule
          </Button>
          {/* <Button variant="glass" className="!bg-silk !text-navy-900" onClick={() => setDraft({ day: 0, branch: data.branches[0], start: "10:00", end: "18:00", employeeId: null })}>
            <CalendarPlus size={15} /> New shift
          </Button> */}
          <Button
            variant="glass"
            className="!bg-silk !text-navy-900"
            disabled={data.locations.length === 0}
            onClick={() =>
              setDraft({
                day: 0,
                branch: data.locations[0].name,
                start: "10:00",
                end: "18:00",
                employeeId: null,
              })
            }
          >
            <CalendarPlus size={15} /> New shift
          </Button>
        </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Scheduled hours" value={kpis.scheduledHours.toLocaleString()} hint="this week" delay={50} />
        <Stat label="Open shifts" value={kpis.openShifts} hint="need cover" tone={kpis.openShifts ? "gold" : "good"} delay={100} />
        {/* <Stat label="Overtime" value={`${kpis.overtimeHours} h`} hint="▲ 8% vs forecast" tone="bad" delay={150} />
        <Stat label="Coverage" value={`${kpis.coverage}%`} hint="target 90%" tone="good" delay={200} /> */}
        <Stat
          label="Overtime"
          value={kpis.overtimeHours == null ? "—" : `${kpis.overtimeHours} h`}
          hint="Worked beyond shift length"
          delay={150}
        />
        <Stat
          label="Coverage"
          value={kpis.coverage == null ? "—" : `${kpis.coverage}%`}
          hint={
            kpis.startedShifts
              ? `${kpis.attendedShifts ?? 0} of ${kpis.startedShifts} started shifts attended`
              : "No shifts have started yet"
          }
          delay={200}
        />
      </div>

      {tab === "roster" && (
        <div className="grid grid-cols-12 gap-4">
          <GlassCard className="col-span-12 2xl:col-span-9" delay={150} bodyClassName="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <button className="glass-strong grid size-9 place-items-center rounded-full" aria-label="Previous week" onClick={() => setWeek((w) => w - 1)}>
                <ChevronLeft size={16} />
              </button>
              <b className="text-sm">{week === 0 ? data.weekLabel : `Week ${week > 0 ? "+" : ""}${week}`}</b>
              <button className="glass-strong grid size-9 place-items-center rounded-full" aria-label="Next week" onClick={() => setWeek((w) => w + 1)}>
                <ChevronRight size={16} />
              </button>
              <div className="flex-1" />
              <Select aria-label="Branch" value={branch} onChange={(e) => setBranch(e.target.value)} className="min-w-0 flex-1 !py-2 sm:!w-48 sm:flex-none">
                {["All branches", ...data.branches].map((b) => (
                  <option key={b}>{b}</option>
                ))}
              </Select>
            </div>
            <div className="overflow-x-auto">
              <div className="grid min-w-[760px] grid-cols-[170px_repeat(7,minmax(0,1fr))] gap-1.5 text-xs">
                <span />
                {data.days.map((d, i) => (
                  <span key={d} className={cn("py-1 text-center font-semibold", i === 0 ? "text-gold-700" : "text-white/70")}>
                    {d}
                  </span>
                ))}
                {employees.map((e) => (
                  <Row key={e.id} label={e.name} sub={`${e.role} · ${e.hours} h`}>
                    {data.days.map((_, day) => (
                      <Cell key={day} items={cell(e.id, day)} onAdd={canManage ? () => setDraft({ day, branch: e.branch, employeeId: e.id, role: e.role, start: "10:00", end: "18:00" }) : undefined} />
                    ))}
                  </Row>
                ))}
                <Row label="Open shifts" sub="needs cover" gold>
                  {data.days.map((_, day) => (
                    <Cell key={day} items={cell(null, day)} />
                  ))}
                </Row>
              </div>
            </div>
            <p className="text-xs text-white/65">{canManage && "Click an empty cell to add a shift · "}gold dashed = open shift · red outline = clash with leave or another shift</p>
          </GlassCard>

          <div className="col-span-12 grid gap-4 md:grid-cols-2 2xl:col-span-3 2xl:grid-cols-1">
            {canManage && (
            <GlassCard title="Ora suggests" icon={<Sparkles size={15} />} delay={250} className="!border-gold-400/40">
              {suggestion ? (
                <div className="space-y-3 text-sm">
                  <p className="text-white/90">
                    {suggestion.branch} · {data.days[suggestion.day]} {suggestion.start} ({suggestion.role}) is open.{" "}
                    {freeEmployee ? <><b>{freeEmployee.name}</b> ({freeEmployee.role}) has no shift that day.</> : "Nobody is free that day. Consider a part-timer."}
                  </p>
                  <div className="flex gap-2">
                    {freeEmployee && (
                      // <Button variant="gold" className="px-3 py-1.5 text-xs" onClick={() => assign(suggestion.id, freeEmployee.id)}>
                      //   Assign {freeEmployee.name.split(" ")[0]}
                      // </Button>
                      <Button
                        variant="gold"
                        className="px-3 py-1.5 text-xs"
                        disabled={assigningShiftId !== null}
                        onClick={() => assign(suggestion.id, freeEmployee.id)}
                      >
                        Assign {freeEmployee.name.split(" ")[0]}
                      </Button>
                    )}
                    <Button className="px-3 py-1.5 text-xs" onClick={() => setTab("open")}>
                      See all open
                    </Button>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-white/70">Every shift is covered this week.</p>
              )}
            </GlassCard>
            )}
            <GlassCard title="Clock-in rules" icon={<ShieldCheck size={15} />} delay={320}>
              <ul className="space-y-2 text-sm text-white/80">
                <li className="flex gap-2"><MapPin size={15} className="mt-0.5 text-gold-700" /> GPS geofence 200 m + selfie</li>
                <li className="flex gap-2"><Fingerprint size={15} className="mt-0.5 text-gold-700" /> Biometric sync (ZKTeco)</li>
                <li className="flex gap-2"><Users size={15} className="mt-0.5 text-gold-700" /> Late after 5 min · Ramadan timings</li>
              </ul>
            </GlassCard>
          </div>
        </div>
      )}

      {tab === "attendance" && (
        <div className="space-y-4">
          <GlassCard title="My attendance" icon={<Fingerprint size={15} />} delay={70}>
            {canSelfClockIn ? (
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  {data.myAttendance ? (
                    <>
                      <Badge tone="green">Currently clocked in</Badge>
                      <p className="mt-2 text-sm text-white/80">
                        Clock-in time:{" "}
                        <span className="font-semibold text-white tabular-nums">
                          {data.myAttendance.clockIn}
                        </span>
                        {data.myAttendance.source === "biometric" && (
                          <span className="text-white/60"> · via biometric device</span>
                        )}
                      </p>
                    </>
                  ) : (
                    <>
                      <Badge tone="navy">Not clocked in</Badge>
                      <p className="mt-2 text-sm text-white/70">
                        Start your attendance record for today.
                      </p>
                    </>
                  )}
                </div>

                <Button
                  variant="gold"
                  disabled={attendanceSaving}
                  onClick={handleAttendanceAction}
                >
                  {attendanceSaving
                    ? "Please wait..."
                    : data.myAttendance
                      ? "Clock out"
                      : "Clock in"}
                </Button>
              </div>
            ) : (
              <p className="text-sm text-white/70">
                Your account is not linked to an employee profile. Contact your administrator to enable self attendance.
              </p>
            )}
          </GlassCard>

          <GlassCard
            title="Today's attendance"
            icon={<Fingerprint size={15} />}
            delay={100}
            action={<Badge tone="gold">live</Badge>}
          >
            {/* Phones: one card per person instead of a sideways-scrolling table. */}
            <ul className="space-y-2 sm:hidden">
              {data.live.length === 0 ? (
                <li className="py-6 text-center text-sm text-white/65">No attendance records for today.</li>
              ) : (
                data.live.map((l) => (
                  <li key={l.id} className="rounded-2xl border border-white/[0.08] bg-silk/70 p-3">
                    <div className="flex items-center gap-2.5">
                      <Avatar name={l.name} size={32} />
                      <span className="min-w-0 flex-1 leading-tight">
                        <b className="block truncate">{l.name}</b>
                        <span className="block truncate text-xs text-white/70">{l.branch}</span>
                      </span>
                      <Badge tone={l.status === "on-time" ? "green" : l.status === "late" ? "red" : l.status === "missing" ? "gold" : "navy"}>
                        {l.status === "late" ? `late ${l.minutesLate}m` : l.status.replace("-", " ")}
                      </Badge>
                    </div>
                    <p className="mt-2 flex justify-between border-t border-white/[0.06] pt-2 text-xs text-white/70">
                      <span>Clock in <b className="tabular-nums text-white/90">{l.time ?? "—"}</b></span>
                      <span>{l.method ?? "—"}</span>
                    </p>
                  </li>
                ))
              )}
            </ul>
            <div className="hidden overflow-x-auto sm:block">
              <table className="w-full min-w-[560px] text-sm">
                <thead>
                  <tr className="text-left text-xs text-white/65">
                    {["Employee", "Branch", "Clock in", "Method", "Status"].map((h) => (
                      <th key={h} className="px-3 pb-2 font-medium">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.live.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-3 py-6 text-center text-white/65">
                        No attendance records for today.
                      </td>
                    </tr>
                  ) : (
                    data.live.map((l) => (
                      <tr key={l.id} className="border-t border-white/[0.06]">
                        <td className="px-3 py-3">
                          <span className="flex items-center gap-2.5">
                            <Avatar name={l.name} size={30} />
                            {l.name}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-white/80">{l.branch}</td>
                        <td className="px-3 py-3 tabular-nums">{l.time ?? "—"}</td>
                        <td className="px-3 py-3 text-white/80">{l.method ?? "—"}</td>
                        <td className="px-3 py-3">
                          <Badge tone={l.status === "on-time" ? "green" : l.status === "late" ? "red" : l.status === "missing" ? "gold" : "navy"}>
                            {l.status === "late" ? `late ${l.minutesLate}m` : l.status.replace("-", " ")}
                          </Badge>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </GlassCard>
        </div>
      )}

      {tab === "open" && (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {open.length === 0 && <p className="text-sm text-white/70">No open shifts.</p>}
          {open.map((s, i) => (
            <GlassCard key={s.id} delay={80 * i} title={`${s.role} · ${s.branch}`} icon={<CalendarPlus size={15} />}>
              <p className="text-sm text-white/80">
                {data.days[s.day]} · {s.start}–{s.end}
              </p>
              {/* <Field label="Assign to">
                <Select defaultValue="" onChange={(e) => e.target.value && assign(s.id, e.target.value)}>
                  <option value="">Choose employee…</option>
                  
                  {draftEmployees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name} · {e.role}
                    </option>
                  ))}
                </Select>
              </Field> */}
              {canManage && (
              <Field label="Assign to">
                <Select
                  defaultValue=""
                  disabled={assigningShiftId !== null}
                  onChange={(e) => {
                    if (e.target.value) {
                      assign(s.id, e.target.value);
                    }
                  }}
                >
                  <option value="">Choose employee…</option>
                  {data.employees
                    .filter((employee) => employee.locationId === s.locationId)
                    .map((employee) => (
                      <option key={employee.id} value={employee.id}>
                        {employee.name} · {employee.role}
                      </option>
                    ))}
                </Select>
              </Field>
              )}
            </GlassCard>
          ))}
        </div>
      )}

      {tab === "swaps" && canManage && (
        <div className="grid gap-4 md:grid-cols-2">
          {data.swaps.map((w, i) => (
            <GlassCard key={w.id} delay={80 * i} title={`${w.from} → ${w.to}`} icon={<Repeat size={15} />}>
              <p className="text-sm text-white/80">{w.shift}</p>
              <p className="mt-1 text-xs text-white/65">Reason: {w.reason}</p>
              <div className="mt-3 flex gap-2">
                <Button className="px-3 py-1.5 text-xs" onClick={() => toast("Swap declined")}>Decline</Button>
                <Button variant="gold" className="px-3 py-1.5 text-xs" onClick={() => toast("Swap approved · both employees notified")}>Approve</Button>
              </div>
            </GlassCard>
          ))}
        </div>
      )}

      <Modal open={!!draft} onClose={() => setDraft(null)} title="New shift">
        {draft && (
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save(); }}>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Day">
                <Select value={draft.day} onChange={(e) => setDraft({ ...draft, day: Number(e.target.value) })}>
                  {data.days.map((d, i) => <option key={d} value={i}>{d}</option>)}
                </Select>
              </Field>
              <Field label="Branch">
                <Select value={draft.branch} onChange={(e) => setDraft({ ...draft, branch: e.target.value })}>
                  {data.branches.map((b) => <option key={b}>{b}</option>)}
                </Select>
              </Field>
              <Field label="Starts"><Input type="time" value={draft.start} onChange={(e) => setDraft({ ...draft, start: e.target.value })} required /></Field>
              <Field label="Ends"><Input type="time" value={draft.end} onChange={(e) => setDraft({ ...draft, end: e.target.value })} required /></Field>
            </div>
            <Field label="Employee (empty = open shift)">
              <Select value={draft.employeeId ?? ""} onChange={(e) => setDraft({ ...draft, employeeId: e.target.value || null })}>
                <option value="">— Open shift —</option>
                {data.employees.map((e) => <option key={e.id} value={e.id}>{e.name} · {e.role}</option>)}
              </Select>
            </Field>
            <Field label="Role"><Input value={draft.role ?? ""} onChange={(e) => setDraft({ ...draft, role: e.target.value })} placeholder="e.g. Waiter" /></Field>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" onClick={() => setDraft(null)}>Cancel</Button>
              {/* <Button variant="gold" type="submit">Save shift</Button> */}
              <Button variant="gold" type="submit" disabled={saving}>
                {saving ? "Saving..." : "Save shift"}
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

function Row({ label, sub, gold, children }: { label: string; sub: string; gold?: boolean; children: React.ReactNode }) {
  return (
    <>
      <div className="flex items-center gap-2 pr-2">
        {gold ? <span className="grid size-7 place-items-center rounded-full border border-dashed border-gold-400 text-gold-700">+</span> : <Avatar name={label} size={28} />}
        <span className="min-w-0 leading-tight">
          <span className={cn("block truncate font-semibold", gold && "text-gold-700")}>{label}</span>
          <span className="block truncate text-[11px] text-white/65">{sub}</span>
        </span>
      </div>
      {children}
    </>
  );
}

function Cell({ items, onAdd }: { items: RosterShift[]; onAdd?: () => void }) {
  if (items.length === 0)
    return onAdd ? (
      <button onClick={onAdd} aria-label="Add shift" className="glass-inset min-h-11 rounded-xl text-white/0 transition hover:text-white/65">
        +
      </button>
    ) : (
      <span className="min-h-11" />
    );
  return (
    <div className="flex flex-col gap-1">
      {items.map((s) => (
        <span
          key={s.id}
          title={`${s.role} · ${s.branch}`}
          className={cn(
            "rounded-xl px-1.5 py-1.5 text-center font-medium tabular-nums",
            !s.employeeId ? "border border-dashed border-gold-400 bg-gold-400/10 text-gold-700" : kindStyle[s.kind],
            s.clash && "ring-2 ring-red-400",
          )}
        >
          {s.start}–{s.end}
          {!s.employeeId && <span className="block text-[10px] text-gold-700/80">{s.branch}</span>}
        </span>
      ))}
    </div>
  );
}
