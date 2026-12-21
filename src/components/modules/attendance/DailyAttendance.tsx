"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Clock3, Fingerprint, UserX } from "lucide-react";
import { GlassCard } from "@/components/ui/GlassCard";
import { Badge, Button } from "@/components/ui/primitives";
import { Field, Input, Select, Stat } from "@/components/ui/kit";
import { addDays, formatMinutes } from "@/modules/attendance/calendar";
import type { AttendanceDayData, AttendanceDayRecord } from "@/modules/attendance/day";
import { cn } from "@/lib/utils";
import { ATTENDANCE_CHANGED_EVENT } from "./LiveAttendance";

type Employee = { id: string; firstName: string; lastName: string };

const SOURCE_LABEL: Record<string, string> = { web: "Web", mobile: "Mobile", biometric: "Biometric", kiosk: "Kiosk" };

export function DailyAttendance({
  initial,
  employees,
  canSeeTeam,
  onCorrectCheckout,
}: {
  initial: AttendanceDayData;
  employees: Employee[];
  canSeeTeam: boolean;
  onCorrectCheckout?: (record: AttendanceDayRecord) => void;
}) {
  const [data, setData] = useState(initial);
  const [date, setDate] = useState(initial.date);
  const [employeeId, setEmployeeId] = useState("");
  const [source, setSource] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const request = useRef(0);
  const tz = data.timezone;

  const load = useCallback(
    async (next: { date: string; employeeId: string; source: string }, quiet = false) => {
      const id = ++request.current;
      if (!quiet) setLoading(true);
      try {
        const params = new URLSearchParams({ date: next.date });
        if (next.employeeId) params.set("employeeId", next.employeeId);
        if (next.source) params.set("source", next.source);
        const res = await fetch(`/api/v1/attendance/day?${params}`, { cache: "no-store" });
        const body = await res.json().catch(() => null);
        if (id !== request.current) return; // a newer request won
        if (!res.ok) throw new Error(body?.error || "Could not load attendance.");
        setData(body as AttendanceDayData);
        setError(null);
      } catch (err) {
        if (id === request.current && !quiet) setError(err instanceof Error ? err.message : "Could not load attendance.");
      } finally {
        if (id === request.current) setLoading(false);
      }
    },
    [],
  );

  const select = (next: Partial<{ date: string; employeeId: string; source: string }>) => {
    const merged = { date, employeeId, source, ...next };
    setDate(merged.date);
    setEmployeeId(merged.employeeId);
    setSource(merged.source);
    void load(merged);
  };

  // A punch landed somewhere: reload the open day quietly.
  const current = useRef({ date, employeeId, source });
  useEffect(() => {
    current.current = { date, employeeId, source };
  });
  useEffect(() => {
    const onChange = () => void load(current.current, true);
    window.addEventListener(ATTENDANCE_CHANGED_EVENT, onChange);
    return () => window.removeEventListener(ATTENDANCE_CHANGED_EVENT, onChange);
  }, [load]);

  const time = (iso: string | null) =>
    iso
      ? new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso))
      : "—";
  const dayLabel = (key: string, opts: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...opts }).format(new Date(`${key}T12:00:00Z`));

  const week = data.week;
  const isToday = date === data.today;
  const isPast = date < data.today;
  const s = data.stats;
  const weekTitle = `${dayLabel(week[0].date, { day: "numeric", month: "short" })} – ${dayLabel(week[6].date, { day: "numeric", month: "short", year: "numeric" })}`;

  return (
    <div className="space-y-4">
      <GlassCard
        title="Daily attendance"
        icon={<CalendarDays size={15} />}
        action={
          <div className="flex items-center gap-1.5">
            <button
              aria-label="Previous week"
              onClick={() => select({ date: addDays(date, -7) })}
              className="grid size-8 place-items-center rounded-full bg-white/10 transition hover:bg-white/15"
            >
              <ChevronLeft size={15} />
            </button>
            <span className="hidden min-w-[150px] text-center text-xs font-semibold text-white/80 sm:inline">{weekTitle}</span>
            <button
              aria-label="Next week"
              onClick={() => select({ date: addDays(date, 7) })}
              className="grid size-8 place-items-center rounded-full bg-white/10 transition hover:bg-white/15"
            >
              <ChevronRight size={15} />
            </button>
            {!isToday && (
              <Button variant="ghost" className="px-3 py-1.5 text-xs" onClick={() => select({ date: data.today })}>
                Today
              </Button>
            )}
          </div>
        }
      >
        <div role="tablist" aria-label="Days of the week" className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          {week.map((day) => {
            const active = day.date === date;
            const future = day.date > data.today;
            return (
              <button
                key={day.date}
                // Keep the selected day in view on narrow screens.
                ref={active ? (el) => { const row = el?.parentElement; if (el && row) row.scrollLeft = el.offsetLeft - (row.clientWidth - el.clientWidth) / 2; } : undefined}
                role="tab"
                aria-selected={active}
                onClick={() => select({ date: day.date })}
                className={cn(
                  "relative flex min-w-[84px] flex-1 flex-col items-center rounded-2xl px-2 py-2.5 text-center transition",
                  active
                    ? "bg-navy-700 text-silk shadow-[0_10px_22px_-12px_rgba(40,36,95,0.8)]"
                    : "glass-inset text-white/80 hover:bg-white/10",
                  future && !active && "opacity-60",
                )}
              >
                {day.date === data.today && (
                  <span className="absolute right-2 top-2 size-1.5 rounded-full bg-gold-400 shadow-[0_0_8px_#FBAE44]" aria-label="Today" />
                )}
                <span className="text-[11px] font-semibold uppercase tracking-wide">{dayLabel(day.date, { weekday: "short" })}</span>
                <span className="font-display text-lg font-bold leading-tight">{dayLabel(day.date, { day: "numeric" })}</span>
                <span className={cn("mt-1 rounded-full px-2 text-[11px] font-semibold", active ? "bg-gold-400 text-navy-900" : "bg-white/10")}>
                  {future ? "—" : `${day.present} in`}
                </span>
                {day.late > 0 && !future && (
                  <span className={cn("mt-0.5 text-[10px]", active ? "text-gold-300" : "text-amber-600")}>{day.late} late</span>
                )}
              </button>
            );
          })}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Field label="Go to date">
            <Input type="date" value={date} onChange={(e) => e.target.value && select({ date: e.target.value })} />
          </Field>
          {canSeeTeam && (
            <Field label="Employee">
              <Select value={employeeId} onChange={(e) => select({ employeeId: e.target.value })}>
                <option value="">All employees</option>
                {employees.map((employee) => (
                  <option key={employee.id} value={employee.id}>
                    {employee.firstName} {employee.lastName}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          <Field label="Source">
            <Select value={source} onChange={(e) => select({ source: e.target.value })}>
              <option value="">All sources</option>
              <option value="biometric">Biometric</option>
              <option value="web">Web</option>
              <option value="mobile">Mobile</option>
              <option value="kiosk">Kiosk</option>
            </Select>
          </Field>
        </div>
        {error && <p className="mt-3 text-sm text-red-500">{error}</p>}
      </GlassCard>

      <div className={cn("grid grid-cols-2 gap-3 lg:grid-cols-5 transition-opacity", loading && "opacity-60")}>
        <Stat label="Present" value={s.present} hint={`${s.clockIns} clock-ins · ${s.biometric} biometric`} tone="good" />
        {isPast ? (
          <Stat label="Missing clock-out" value={s.missingClockOut} hint="Never clocked out" tone={s.missingClockOut > 0 ? "bad" : "neutral"} />
        ) : (
          <Stat label="Clocked in now" value={isToday ? s.clockedIn : 0} hint={isToday ? "Still at work" : "Day has not started"} tone="gold" />
        )}
        <Stat label="Late arrivals" value={s.late} hint="After start time and grace" tone={s.late > 0 ? "bad" : "neutral"} />
        <Stat label="Hours worked" value={formatMinutes(s.workedMinutes)} hint={isToday ? "Includes time so far" : "Clocked-out time"} />
        {canSeeTeam && (
          <Stat
            label="Not clocked in"
            value={s.notClockedIn}
            hint={`of ${s.rostered} rostered with a started shift`}
            tone={s.notClockedIn > 0 ? "bad" : "neutral"}
          />
        )}
      </div>

      <GlassCard
        title={`${dayLabel(date, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}`}
        icon={<Clock3 size={15} />}
        action={<span className="whitespace-nowrap"><Badge tone="gold">{data.records.length} {data.records.length === 1 ? "record" : "records"}</Badge></span>}
        bodyClassName="p-0"
      >
        {data.records.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-semibold">No attendance on this day</p>
            <p className="mt-1 text-sm text-white/65">
              {date > data.today ? "This day has not happened yet." : "Clock-ins from the app and biometric devices appear here automatically."}
            </p>
          </div>
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[860px] text-left text-sm">
                <thead>
                  <tr className="border-b border-white/10 text-xs text-white/60">
                    <th className="px-5 py-3 font-medium">Employee</th>
                    <th className="px-5 py-3 font-medium">Clock in</th>
                    <th className="px-5 py-3 font-medium">Clock out</th>
                    <th className="px-5 py-3 font-medium">Worked</th>
                    <th className="px-5 py-3 font-medium">Arrival</th>
                    <th className="px-5 py-3 font-medium">Shift</th>
                    <th className="px-5 py-3 font-medium">Source</th>
                    <th className="px-5 py-3 font-medium">Status</th>
                    {canSeeTeam && onCorrectCheckout && (
                      <th className="px-5 py-3 font-medium">Actions</th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {data.records.map((record) => (
                    <tr key={record.id} className="border-b border-white/10 last:border-0">
                      <td className="px-5 py-3.5">
                        <div className="font-semibold">{record.employeeName}</div>
                        <div className="text-xs text-white/55">{record.branch}</div>
                      </td>
                      <td className="px-5 py-3.5 tabular-nums">{time(record.clockIn)}</td>
                      <td className="px-5 py-3.5 tabular-nums">{time(record.clockOut)}</td>
                      <td className="px-5 py-3.5 tabular-nums">{record.state === "missing-clock-out" ? "—" : formatMinutes(record.workedMinutes)}</td>
                      <td className="px-5 py-3.5"><Arrival record={record} /></td>
                      <td className="px-5 py-3.5 text-white/70 tabular-nums">
                        {record.shift ? `${time(record.shift.startsAt)}–${time(record.shift.endsAt)}` : <span className="text-white/45">No shift</span>}
                      </td>
                      <td className="px-5 py-3.5"><SourceLabel source={record.source} /></td>
                      <td className="px-5 py-3.5"><State record={record} /></td>
                      {canSeeTeam && onCorrectCheckout && (
                        <td className="px-5 py-3.5">
                          {(record.state === "open" || record.state === "missing-clock-out") && !record.clockOut && (
                            <button
                              type="button"
                              onClick={() => onCorrectCheckout(record)}
                              className="rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-white/15"
                            >
                              Correct checkout
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <ul className="divide-y divide-white/10 md:hidden">
              {data.records.map((record) => (
                <li key={record.id} className="px-4 py-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="font-semibold">{record.employeeName}</div>
                      <div className="text-xs text-white/55">{record.branch}</div>
                    </div>
                    <State record={record} />
                  </div>
                  {canSeeTeam && onCorrectCheckout && (record.state === "open" || record.state === "missing-clock-out") && !record.clockOut && (
                    <div className="mt-2">
                      <button
                        type="button"
                        onClick={() => onCorrectCheckout(record)}
                        className="rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-white/15"
                      >
                        Correct checkout
                      </button>
                    </div>
                  )}
                  <div className="mt-2 grid grid-cols-3 gap-2 text-xs">
                    <div><div className="text-white/55">In</div><div className="font-semibold tabular-nums">{time(record.clockIn)}</div></div>
                    <div><div className="text-white/55">Out</div><div className="font-semibold tabular-nums">{time(record.clockOut)}</div></div>
                    <div><div className="text-white/55">Worked</div><div className="font-semibold tabular-nums">{record.state === "missing-clock-out" ? "—" : formatMinutes(record.workedMinutes)}</div></div>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                    {(record.shift || record.minutesLate > 0) && <Arrival record={record} />}
                    <SourceLabel source={record.source} />
                    {!record.shift && <span className="text-white/45">No shift</span>}
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
        {data.truncated && (
          <p className="border-t border-white/10 px-5 py-3 text-xs text-white/60">
            Showing the latest {data.records.length} of {s.clockIns} clock-ins. Totals above include all of them.
          </p>
        )}
      </GlassCard>

      {canSeeTeam && data.notClockedIn.length > 0 && (
        <GlassCard title="Rostered but not clocked in" icon={<UserX size={15} />} action={<Badge tone="red">{data.notClockedIn.length}</Badge>}>
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {data.notClockedIn.map((person) => (
              <li key={person.employeeId} className="glass-inset flex items-center justify-between gap-3 rounded-2xl px-3 py-2.5 text-sm">
                <div>
                  <div className="font-semibold">{person.name}</div>
                  <div className="text-xs text-white/55">{person.branch}</div>
                </div>
                <span className="text-xs text-white/70 tabular-nums">Shift {time(person.shiftStart)}</span>
              </li>
            ))}
          </ul>
        </GlassCard>
      )}
    </div>
  );
}

function Arrival({ record }: { record: AttendanceDayRecord }) {
  if (record.minutesLate > 0) return <Badge tone="red">Late · {record.minutesLate} min</Badge>;
  // Without a shift, lateness comes from the work schedule if there is one.
  if (!record.shift) return <span className="text-xs text-white/55">—</span>;
  return <Badge tone="green">On time</Badge>;
}

function State({ record }: { record: AttendanceDayRecord }) {
  if (record.state === "open") return <Badge tone="gold">Working</Badge>;
  if (record.state === "missing-clock-out") return <Badge tone="red">Missing clock-out</Badge>;
  return <Badge tone="navy">Done</Badge>;
}

function SourceLabel({ source }: { source: string }) {
  return (
    <span className="inline-flex items-center gap-1 text-xs text-white/75">
      {source === "biometric" && <Fingerprint size={12} className="text-gold-600" />}
      {SOURCE_LABEL[source] ?? source}
    </span>
  );
}
