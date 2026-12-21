
"use client";

import { GlassCard } from "@/components/ui/GlassCard";
import { Stat } from "@/components/ui/kit";
import type { AttendanceRecord, AttendanceRecordsData } from "@/modules/attendance/types";
import { CalendarDays } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ATTENDANCE_CHANGED_EVENT } from "./LiveAttendance";
import { DailyAttendance } from "./DailyAttendance";
import type { AttendanceDayData } from "@/modules/attendance/day";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { Filter, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/primitives";
import { Field, Input, Modal, Select, Tabs, useToast } from "@/components/ui/kit";

type AttendanceEmployee = {
    id: string;
    firstName: string;
    lastName: string;
};

type AttendanceViewProps = {
    data: AttendanceRecordsData;
    /** Query behind `data` (this week), for paging and Reset. */
    initialQuery: string;
    day: AttendanceDayData;
    canSeeTeam: boolean;
    timezone: string;
    employees: AttendanceEmployee[];
};

type AttendanceExceptionStatus =
    | "OPEN"
    | "UNDER_REVIEW"
    | "RESOLVED"
    | "DISMISSED";

type AttendanceException = {
    id: string;
    type:
    | "UNSCHEDULED_ATTENDANCE"
    | "MISSING_CLOCK_OUT"
    | "UNMAPPED_BIOMETRIC_PUNCH"
    | "FAILED_BIOMETRIC_PUNCH"
    | "INVALID_BIOMETRIC_PUNCH"
    | "OUTSIDE_SCHEDULE"
    | "EARLY_DEPARTURE"
    | "INCOMPLETE_ATTENDANCE";
    status: AttendanceExceptionStatus;
    description: string | null;
    occurredAt: string;
    resolutionNote: string | null;
    employee: {
        id: string;
        firstName: string;
        lastName: string;
        email: string | null;
        location: { id: string; name: string } | null;
    } | null;
    attendance: {
        id: string;
        clockIn: string;
        clockOut: string | null;
        source: string;
    } | null;
    shift: {
        id: string;
        startsAt: string;
        endsAt: string;
        status: string;
    } | null;
    biometricPunch: {
        id: string;
        pin: string;
        occurredAt: string;
        status: string;
        errorMessage: string | null;
    } | null;
    resolvedByUser: {
        id: string;
        name: string;
    } | null;
};

export function AttendanceView({
    data,
    initialQuery,
    day,
    canSeeTeam,
    timezone,
    employees,
}: AttendanceViewProps) {

    const router = useRouter();
    const toast = useToast();
    const [activeTab, setActiveTab] = useState<"daily" | "records" | "exceptions">("daily");

    const [exceptions, setExceptions] = useState<AttendanceException[]>([]);
    const [exceptionStatus, setExceptionStatus] = useState("");
    const [exceptionType, setExceptionType] = useState("");
    const [exceptionsLoading, setExceptionsLoading] = useState(false);
    const [updatingExceptionId, setUpdatingExceptionId] = useState<string | null>(null);
    const [resolutionNotes, setResolutionNotes] = useState<Record<string, string>>({});

    const [from, setFrom] = useState("");
    const [to, setTo] = useState("");
    const [employeeId, setEmployeeId] = useState("");
    const [source, setSource] = useState("");
    const [correctingRecord, setCorrectingRecord] = useState<AttendanceRecord | null>(null);
    const [correctClockOut, setCorrectClockOut] = useState("");
    const [correctReason, setCorrectReason] = useState("");
    const [correcting, setCorrecting] = useState(false);

    const toZonedDatetimeLocal = (date: Date) => {
        const parts = new Intl.DateTimeFormat("en-CA", {
            timeZone: timezone,
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
            hour12: false,
        }).formatToParts(date);
        const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
        const hh = get("hour") === "24" ? "00" : get("hour");
        return `${get("year")}-${get("month")}-${get("day")}T${hh}:${get("minute")}`;
    };

    const fromZonedDatetimeLocal = (value: string): Date | null => {
        const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
        if (!match) return null;
        const [, y, m, d, hh, mm] = match;
        const target = Date.UTC(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), 0, 0);
        let guess = target;
        for (let i = 0; i < 3; i++) {
            const localStr = toZonedDatetimeLocal(new Date(guess));
            const lm = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(localStr);
            if (!lm) break;
            const localUtc = Date.UTC(Number(lm[1]), Number(lm[2]) - 1, Number(lm[3]), Number(lm[4]), Number(lm[5]), 0, 0);
            guess += target - localUtc;
        }
        const result = new Date(guess);
        if (Number.isNaN(result.getTime()) || toZonedDatetimeLocal(result) !== value) {
            return null;
        }
        return result;
    };

    const [recordsData, setRecordsData] = useState(data);
    // null = showing the server's default (this week); otherwise the last query the user ran.
    const [query, setQuery] = useState<string | null>(null);
    const [prevData, setPrevData] = useState(data);

    // Background refresh (live attendance) brings new server data: show it
    // unless the user is looking at their own filtered view.
    if (data !== prevData) {
        setPrevData(data);
        if (query === null) setRecordsData(data);
    }
    const [loading, setLoading] = useState(false);

    const getZonedDayStart = (dateKey: string) => {
        const [year, month, day] = dateKey.split("-").map(Number);
        const target = Date.UTC(year, month - 1, day);

        let low = target - 36 * 60 * 60 * 1000;
        let high = target + 36 * 60 * 60 * 1000;

        const getKey = (value: number) =>
            new Intl.DateTimeFormat("en-CA", {
                timeZone: timezone,
                year: "numeric",
                month: "2-digit",
                day: "2-digit",
            }).format(new Date(value));

        while (getKey(low) >= dateKey) low -= 86400000;
        while (getKey(high) < dateKey) high += 86400000;

        while (high - low > 1) {
            const mid = Math.floor((low + high) / 2);
            if (getKey(mid) >= dateKey) high = mid;
            else low = mid;
        }

        return new Date(high).toISOString();
    };


    const applyFilters = async () => {
        if (from && to && from > to) {
            console.error("Start date must be before or equal to end date.");
            return;
        }

        setLoading(true);

        try {
            const params = new URLSearchParams();

            if (from) {
                params.set("from", getZonedDayStart(from));
            }

            if (to) {
                const [year, month, day] = to.split("-").map(Number);
                const nextDate = new Date(Date.UTC(year, month - 1, day + 1));
                const nextDateKey = [
                    nextDate.getUTCFullYear(),
                    String(nextDate.getUTCMonth() + 1).padStart(2, "0"),
                    String(nextDate.getUTCDate()).padStart(2, "0"),
                ].join("-");

                params.set("to", getZonedDayStart(nextDateKey));
            }

            if (employeeId) params.set("employeeId", employeeId);
            if (source) params.set("source", source);

            params.set("page", "1");
            params.set("limit", "25");

            const response = await fetch(
                `/api/v1/attendance?${params.toString()}`,
            );

            const result = await response.json();

            if (!response.ok) {
                throw new Error(result.error || "Could not load attendance.");
            }

            setRecordsData(result);
            setQuery(params.toString());
        } catch (error) {
            console.error("Attendance filter error:", error);
        } finally {
            setLoading(false);
        }
    };

    const loadExceptions = async (
        status = exceptionStatus,
        type = exceptionType,
    ) => {
        setExceptionsLoading(true);

        try {
            const params = new URLSearchParams();

            if (status) params.set("status", status);
            if (type) params.set("type", type);

            params.set("limit", "50");

            const response = await fetch(
                `/api/v1/attendance/exceptions?${params.toString()}`,
            );

            const result = await response.json();

            if (!response.ok) {
                throw new Error(
                    result.error || "Could not load attendance exceptions.",
                );
            }

            setExceptions(result);
        } catch (error) {
            const message =
                error instanceof Error
                    ? error.message
                    : "Could not load attendance exceptions.";

            console.error("Attendance exceptions error:", error);
            toast(message);
        } finally {
            setExceptionsLoading(false);
        }
    };

    const updateException = async (
        exceptionId: string,
        status: "UNDER_REVIEW" | "RESOLVED" | "DISMISSED",
    ) => {
        setUpdatingExceptionId(exceptionId);

        try {
            const response = await fetch(
                `/api/v1/attendance/exceptions/${exceptionId}`,
                {
                    method: "PATCH",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({
                        status,
                        resolutionNote:
                            status === "RESOLVED" || status === "DISMISSED"
                                ? resolutionNotes[exceptionId]?.trim() || undefined
                                : undefined,
                    }),
                },
            );

            const result = await response.json();

            if (!response.ok) {
                throw new Error(
                    result.error || "Could not update attendance exception.",
                );
            }

            await loadExceptions();
            toast("Attendance exception updated successfully.");
        } catch (error) {
            const message =
                error instanceof Error
                    ? error.message
                    : "Could not update attendance exception.";

            console.error("Update attendance exception error:", error);
            toast(message);
        } finally {
            setUpdatingExceptionId(null);
        }
    };

    // A punch landed (biometric or web): reload whatever view is open, quietly.
    const live = useRef({ query, activeTab, loadExceptions });
    useEffect(() => {
        live.current = { query, activeTab, loadExceptions };
    });
    useEffect(() => {
        const onChange = async () => {
            const { query: current, activeTab: tab, loadExceptions: reloadExceptions } = live.current;
            if (tab === "exceptions") void reloadExceptions();
            if (current === null) return; // the page refresh brings the default view
            try {
                const response = await fetch(`/api/v1/attendance?${current}`, { cache: "no-store" });
                if (response.ok) setRecordsData(await response.json());
            } catch {
                // Next change will try again.
            }
        };
        window.addEventListener(ATTENDANCE_CHANGED_EVENT, onChange);
        return () => window.removeEventListener(ATTENDANCE_CHANGED_EVENT, onChange);
    }, []);

    const formatTime = (date: Date | string | null) => {
        if (!date) return "—";

        return new Intl.DateTimeFormat("en-PK", {
            timeZone: timezone,
            dateStyle: "medium",
            timeStyle: "short",
        }).format(new Date(date));
    };

    const totalRecords = recordsData.pagination.total;
    const currentlyClockedIn = recordsData.summary.open;
    const lateRecords = recordsData.summary.late;

    const goToPage = async (page: number) => {
        const params = new URLSearchParams(query ?? initialQuery);
        params.set("page", String(page));
        setLoading(true);
        try {
            const response = await fetch(`/api/v1/attendance?${params}`, { cache: "no-store" });
            const result = await response.json();
            if (!response.ok) throw new Error(result.error || "Could not load attendance.");
            setRecordsData(result);
            setQuery(params.toString());
        } catch (error) {
            toast(error instanceof Error ? error.message : "Could not load attendance.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="space-y-6">
            <Tabs
                tabs={
                    canSeeTeam
                        ? [
                            { id: "daily", label: "Daily" },
                            { id: "records", label: "Date range" },
                            { id: "exceptions", label: "Exceptions" },
                        ]
                        : [
                            { id: "daily", label: "Daily" },
                            { id: "records", label: "Date range" },
                        ]
                }
                value={activeTab}
                onChange={(tab) => {
                    setActiveTab(tab);

                    if (tab === "exceptions") {
                        void loadExceptions();
                    }
                }}
            />

            {activeTab === "daily" && (
                <DailyAttendance
                    initial={day}
                    employees={employees}
                    canSeeTeam={canSeeTeam}
                    onCorrectCheckout={(rec) => {
                        setCorrectingRecord({
                            id: rec.id,
                            employeeId: rec.employeeId,
                            employeeName: rec.employeeName,
                            branch: rec.branch,
                            branchId: null,
                            clockIn: new Date(rec.clockIn),
                            clockOut: null,
                            status: rec.state === "missing-clock-out" ? "MISSING_CHECKOUT" : "OPEN",
                            minutesLate: rec.minutesLate,
                            source: rec.source,
                            shift: rec.shift
                                ? {
                                    id: "",
                                    startsAt: new Date(rec.shift.startsAt),
                                    endsAt: new Date(rec.shift.endsAt),
                                    status: "PUBLISHED",
                                }
                                : null,
                            exceptionCount: rec.exceptionCount,
                        });
                        setCorrectClockOut(toZonedDatetimeLocal(new Date()));
                        setCorrectReason("");
                    }}
                />
            )}

            {activeTab === "records" && (
                <>
                    <GlassCard
                        title="Filter attendance"
                        icon={<Filter size={15} />}
                    >
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                            <Field label="From date">
                                <Input
                                    type="date"
                                    value={from}
                                    max={to || undefined}
                                    onChange={(e) => setFrom(e.target.value)}
                                />
                            </Field>

                            <Field label="To date">
                                <Input
                                    type="date"
                                    value={to}
                                    min={from || undefined}
                                    onChange={(e) => setTo(e.target.value)}
                                />
                            </Field>

                            <Field label="Employee">
                                <Select
                                    value={employeeId}
                                    onChange={(e) => setEmployeeId(e.target.value)}
                                >
                                    <option value="">All employees</option>
                                    {employees.map((employee) => (
                                        <option key={employee.id} value={employee.id}>
                                            {employee.firstName} {employee.lastName}
                                        </option>
                                    ))}
                                </Select>
                            </Field>

                            <Field label="Source">
                                <Select
                                    value={source}
                                    onChange={(e) => setSource(e.target.value)}
                                >
                                    <option value="">All sources</option>
                                    <option value="web">Web</option>
                                    <option value="mobile">Mobile</option>
                                    <option value="biometric">Biometric</option>
                                    <option value="kiosk">Kiosk</option>
                                </Select>
                            </Field>
                        </div>

                        <div className="mt-4 flex flex-wrap justify-end gap-2">
                            <Button
                                variant="ghost"
                                className="px-3 py-2 text-xs"
                                disabled={loading}
                                onClick={async () => {
                                    setFrom("");
                                    setTo("");
                                    setEmployeeId("");
                                    setSource("");

                                    setLoading(true);

                                    try {
                                        const response = await fetch(
                                            `/api/v1/attendance?${initialQuery}`,
                                            { cache: "no-store" },
                                        );
                                        const result = await response.json();

                                        if (!response.ok) {
                                            throw new Error(result.error || "Could not reset attendance filters.");
                                        }

                                        setRecordsData(result);
                                        setQuery(null);
                                    } catch (error) {
                                        console.error("Attendance reset error:", error);
                                    } finally {
                                        setLoading(false);
                                    }
                                }}
                            >
                                <RotateCcw size={13} />
                                Reset
                            </Button>

                            <Button
                                variant="gold"
                                className="px-4 py-2 text-xs"
                                disabled={loading}
                                onClick={applyFilters}
                            >
                                <Filter size={13} />
                                {loading ? "Applying..." : "Apply filters"}
                            </Button>
                        </div>
                    </GlassCard>

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Stat
                    label="Attendance records"
                    value={totalRecords}
                    hint="In the selected range"
                />
                <Stat
                    label="Employees"
                    value={recordsData.summary.employees}
                    hint="With at least one clock-in"
                    tone="good"
                />
                <Stat
                    label="Not clocked out"
                    value={currentlyClockedIn}
                    hint="Open records in the range"
                    tone="gold"
                />
                <Stat
                    label="Late arrivals"
                    value={lateRecords}
                    hint="Clock-ins after start and grace"
                    tone={lateRecords > 0 ? "bad" : "neutral"}
                />
            </div>

            <GlassCard
                title="Attendance records"
                icon={<CalendarDays size={15} />}
                bodyClassName="p-0"
            >
                {recordsData.records.length === 0 ? (
                    <div className="px-6 py-12 text-center">
                        <p className="text-sm font-medium text-[var(--text-primary)]">
                            No attendance records found
                        </p>
                        <p className="mt-1 text-sm text-[var(--text-muted)]">
                            Attendance activity will appear here when employees
                            clock in.
                        </p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[850px] text-left text-sm">
                            <thead>
                                <tr className="border-b border-[var(--border)] text-xs text-[var(--text-muted)]">
                                    <th className="px-5 py-3 font-medium">Employee</th>
                                    <th className="px-5 py-3 font-medium">Branch</th>
                                    <th className="px-5 py-3 font-medium">Clock in</th>
                                    <th className="px-5 py-3 font-medium">Clock out</th>
                                    <th className="px-5 py-3 font-medium">Shift</th>
                                    <th className="px-5 py-3 font-medium">Source</th>
                                    <th className="px-5 py-3 font-medium">Status</th>
                                    {canSeeTeam && (
                                        <th className="px-5 py-3 font-medium">Actions</th>
                                    )}
                                </tr>
                            </thead>
                            <tbody>
                                {recordsData.records.map((record) => (
                                    <tr
                                        key={record.id}
                                        className="border-b border-[var(--border)] last:border-0"
                                    >
                                        <td className="px-5 py-4 font-medium text-[var(--text-primary)]">
                                            {record.employeeName}
                                        </td>
                                        <td className="px-5 py-4 text-[var(--text-secondary)]">
                                            {record.branch}
                                        </td>
                                        <td className="px-5 py-4 text-[var(--text-secondary)]">
                                            {formatTime(record.clockIn)}
                                        </td>
                                        <td className="px-5 py-4 text-[var(--text-secondary)]">
                                            {formatTime(record.clockOut)}
                                        </td>
                                        <td className="px-5 py-4 text-[var(--text-secondary)]">
                                            {record.shift
                                                ? `${formatTime(record.shift.startsAt)} – ${formatTime(record.shift.endsAt)}`
                                                : "No shift"}
                                        </td>
                                        <td className="px-5 py-4 capitalize text-[var(--text-secondary)]">
                                            {record.source}
                                        </td>
                                        <td className="px-5 py-4">
                                            <div className="flex flex-col gap-0.5">
                                                <span className="text-xs font-medium text-[var(--text-primary)]">
                                                    {record.status === "OPEN"
                                                        ? "Open"
                                                        : record.status === "MISSING_CHECKOUT"
                                                            ? "Missing checkout"
                                                            : "Completed"}
                                                </span>
                                                {record.minutesLate > 0 ? (
                                                    <span className="text-xs text-amber-500">
                                                        Late · {record.minutesLate} min
                                                    </span>
                                                ) : (
                                                    <span className="text-xs text-emerald-500">
                                                        On time
                                                    </span>
                                                )}
                                            </div>
                                        </td>
                                        {canSeeTeam && (
                                            <td className="px-5 py-4">
                                                {(record.status === "OPEN" || record.status === "MISSING_CHECKOUT") && !record.clockOut && (
                                                    <Button
                                                        type="button"
                                                        className="px-3 py-1.5 text-xs"
                                                        onClick={() => {
                                                            setCorrectingRecord(record);
                                                            setCorrectClockOut(toZonedDatetimeLocal(new Date()));
                                                            setCorrectReason("");
                                                        }}
                                                    >
                                                        Correct checkout
                                                    </Button>
                                                )}
                                            </td>
                                        )}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
                <div className="flex items-center justify-between border-t border-[var(--border)] px-5 py-3 text-xs text-[var(--text-muted)]">
                    <span>
                        Showing {recordsData.records.length} of {recordsData.pagination.total} records
                    </span>
                    <span className="flex items-center gap-2">
                        <button
                            aria-label="Previous page"
                            disabled={loading || recordsData.pagination.page <= 1}
                            onClick={() => void goToPage(recordsData.pagination.page - 1)}
                            className="grid size-7 place-items-center rounded-full bg-white/10 transition hover:bg-white/15 disabled:opacity-40"
                        >
                            <ChevronLeft size={14} />
                        </button>
                        Page {recordsData.pagination.page} of {Math.max(1, recordsData.pagination.totalPages)}
                        <button
                            aria-label="Next page"
                            disabled={loading || recordsData.pagination.page >= recordsData.pagination.totalPages}
                            onClick={() => void goToPage(recordsData.pagination.page + 1)}
                            className="grid size-7 place-items-center rounded-full bg-white/10 transition hover:bg-white/15 disabled:opacity-40"
                        >
                            <ChevronRight size={14} />
                        </button>
                    </span>
                </div>
            </GlassCard>
                </>
            )}

            {activeTab === "exceptions" && (
                <div className="space-y-6">
                    <GlassCard
                        title="Filter exceptions"
                        icon={<Filter size={15} />}
                    >
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <Field label="Status">
                                <Select
                                    value={exceptionStatus}
                                    onChange={(e) => setExceptionStatus(e.target.value)}
                                >
                                    <option value="">All statuses</option>
                                    <option value="OPEN">Open</option>
                                    <option value="UNDER_REVIEW">Under review</option>
                                    <option value="RESOLVED">Resolved</option>
                                    <option value="DISMISSED">Dismissed</option>
                                </Select>
                            </Field>

                            <Field label="Exception type">
                                <Select
                                    value={exceptionType}
                                    onChange={(e) => setExceptionType(e.target.value)}
                                >
                                    <option value="">All types</option>
                                    <option value="MISSING_CLOCK_OUT">Missing clock-out</option>
                                    <option value="UNSCHEDULED_ATTENDANCE">Unscheduled attendance</option>
                                    <option value="UNMAPPED_BIOMETRIC_PUNCH">Unmapped biometric punch</option>
                                    <option value="FAILED_BIOMETRIC_PUNCH">Failed biometric punch</option>
                                    <option value="INVALID_BIOMETRIC_PUNCH">Invalid biometric punch</option>
                                    <option value="OUTSIDE_SCHEDULE">Outside schedule</option>
                                    <option value="EARLY_DEPARTURE">Early departure</option>
                                    <option value="INCOMPLETE_ATTENDANCE">Incomplete attendance</option>
                                </Select>
                            </Field>
                        </div>

                        <div className="mt-4 flex justify-end gap-2">
                            <Button
                                variant="ghost"
                                disabled={exceptionsLoading}
                                onClick={() => {
                                    setExceptionStatus("");
                                    setExceptionType("");
                                    void loadExceptions("", "");
                                }}
                            >
                                <RotateCcw size={13} />
                                Reset
                            </Button>

                            <Button
                                variant="gold"
                                disabled={exceptionsLoading}
                                onClick={() => void loadExceptions()}
                            >
                                <Filter size={13} />
                                {exceptionsLoading ? "Loading..." : "Apply filters"}
                            </Button>
                        </div>
                    </GlassCard>

                    <GlassCard
                        title="Attendance exceptions"
                        icon={<CalendarDays size={15} />}
                        action={
                            <span className="text-xs text-[var(--text-muted)]">
                                {exceptions.length} records
                            </span>
                        }
                    >
                        {exceptionsLoading ? (
                            <p className="py-8 text-center text-sm text-[var(--text-muted)]">
                                Loading exceptions...
                            </p>
                        ) : exceptions.length === 0 ? (
                            <p className="py-8 text-center text-sm text-[var(--text-muted)]">
                                No attendance exceptions found.
                            </p>
                        ) : (
                            <div className="divide-y divide-[var(--border)]">
                                {exceptions.map((exception) => (
                                    <div key={exception.id} className="space-y-3 py-4">
                                        <div className="flex flex-wrap items-start justify-between gap-3">
                                            <div>
                                                <p className="text-sm font-medium">
                                                    {exception.type.replaceAll("_", " ")}
                                                </p>
                                                <p className="mt-1 text-xs text-[var(--text-muted)]">
                                                    {exception.employee
                                                        ? `${exception.employee.firstName} ${exception.employee.lastName}`
                                                        : "Unassigned employee"}
                                                    {exception.employee?.location
                                                        ? ` · ${exception.employee.location.name}`
                                                        : ""}
                                                </p>
                                            </div>

                                            <span className="rounded-full border border-[var(--border)] px-3 py-1 text-xs">
                                                {exception.status.replaceAll("_", " ")}
                                            </span>
                                        </div>

                                        {exception.description && (
                                            <p className="text-sm text-[var(--text-muted)]">
                                                {exception.description}
                                            </p>
                                        )}

                                        <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-[var(--text-muted)]">
                                            <span>
                                                Occurred: {new Date(exception.occurredAt).toLocaleString()}
                                            </span>

                                            {exception.attendance && (
                                                <span>
                                                    Source: {exception.attendance.source}
                                                </span>
                                            )}

                                            {exception.biometricPunch && (
                                                <span>
                                                    Biometric PIN: {exception.biometricPunch.pin}
                                                </span>
                                            )}
                                        </div>

                                        {exception.resolutionNote && (
                                            <p className="text-xs text-[var(--text-muted)]">
                                                Resolution note: {exception.resolutionNote}
                                            </p>
                                        )}
                                        {exception.status !== "RESOLVED" &&
                                            exception.status !== "DISMISSED" && (
                                                <div className="space-y-3 border-t border-[var(--border)] pt-3">
                                                    <div>
                                                        <label className="mb-1 block text-xs text-[var(--text-muted)]">
                                                            Resolution note (optional)
                                                        </label>
                                                        <textarea
                                                            value={resolutionNotes[exception.id] ?? ""}
                                                            onChange={(e) =>
                                                                setResolutionNotes((current) => ({
                                                                    ...current,
                                                                    [exception.id]: e.target.value,
                                                                }))
                                                            }
                                                            maxLength={1000}
                                                            rows={2}
                                                            placeholder="Add details about the action taken..."
                                                            className="w-full rounded-xl border border-[var(--border)] bg-white/5 px-3 py-2 text-sm text-white outline-none focus:border-gold-400"
                                                        />
                                                    </div>

                                                    <div className="flex flex-wrap gap-2">
                                                        {exception.status === "OPEN" && (
                                                            <Button
                                                                variant="glass"
                                                                disabled={updatingExceptionId === exception.id}
                                                                onClick={() =>
                                                                    void updateException(exception.id, "UNDER_REVIEW")
                                                                }
                                                            >
                                                                Mark under review
                                                            </Button>
                                                        )}

                                                        <Button
                                                            variant="gold"
                                                            disabled={updatingExceptionId === exception.id}
                                                            onClick={() =>
                                                                void updateException(exception.id, "RESOLVED")
                                                            }
                                                        >
                                                            Resolve
                                                        </Button>

                                                        <Button
                                                            variant="ghost"
                                                            disabled={updatingExceptionId === exception.id}
                                                            onClick={() =>
                                                                void updateException(exception.id, "DISMISSED")
                                                            }
                                                        >
                                                            Dismiss
                                                        </Button>
                                                    </div>
                                                </div>
                                            )}
                                    </div>
                                ))}
                            </div>
                        )}
                    </GlassCard>
                </div>
            )}

            <Modal
                open={!!correctingRecord}
                onClose={() => {
                    if (!correcting) setCorrectingRecord(null);
                }}
                title="Correct checkout"
            >
                {correctingRecord && (
                    <form
                        className="space-y-4"
                        onSubmit={async (e) => {
                            e.preventDefault();
                            const parsedClockOut = fromZonedDatetimeLocal(correctClockOut);
                            if (!parsedClockOut) {
                                toast("Please enter a valid checkout date and time.");
                                return;
                            }
                            if (parsedClockOut <= new Date(correctingRecord.clockIn)) {
                                toast("Checkout time must be after the original clock-in time.");
                                return;
                            }
                            if (correctReason.trim().length < 3) {
                                toast("Please provide a correction reason (at least 3 characters).");
                                return;
                            }

                            setCorrecting(true);
                            try {
                                const res = await fetch(
                                    `/api/v1/attendance/${encodeURIComponent(correctingRecord.id)}/correct`,
                                    {
                                        method: "PATCH",
                                        headers: { "Content-Type": "application/json" },
                                        body: JSON.stringify({
                                            clockOut: parsedClockOut.toISOString(),
                                            reason: correctReason.trim(),
                                        }),
                                    },
                                );
                                const body = await res.json();
                                if (!res.ok) {
                                    throw new Error(body?.error ?? "Unable to save checkout correction.");
                                }
                                let refreshFailed = false;
                                try {
                                    const currentParams = new URLSearchParams(query ?? initialQuery);
                                    currentParams.set("page", String(recordsData.pagination.page));
                                    const refreshRes = await fetch(`/api/v1/attendance?${currentParams.toString()}`, {
                                        cache: "no-store",
                                    });
                                    if (!refreshRes.ok) {
                                        refreshFailed = true;
                                    } else {
                                        const refreshed = await refreshRes.json();
                                        setRecordsData(refreshed);
                                    }
                                    await loadExceptions();
                                } catch {
                                    refreshFailed = true;
                                }
                                window.dispatchEvent(new Event(ATTENDANCE_CHANGED_EVENT));
                                router.refresh();
                                setCorrectingRecord(null);
                                toast(
                                    refreshFailed
                                        ? "Checkout corrected, but failed to refresh the list. Please reload."
                                        : "Checkout corrected",
                                );
                            } catch (err) {
                                toast(
                                    err instanceof Error
                                        ? err.message
                                        : "Unable to save checkout correction.",
                                );
                            } finally {
                                setCorrecting(false);
                            }
                        }}
                    >
                        <div className="space-y-1 text-sm">
                            <p className="font-medium text-[var(--text-primary)]">
                                {correctingRecord.employeeName}
                            </p>
                            <p className="text-xs text-[var(--text-muted)]">
                                Original clock-in: {formatTime(correctingRecord.clockIn)} ({timezone})
                            </p>
                        </div>

                        <Field label={`Checkout date & time (${timezone})`}>
                            <Input
                                type="datetime-local"
                                required
                                value={correctClockOut}
                                onChange={(e) => setCorrectClockOut(e.target.value)}
                            />
                        </Field>

                        <Field label="Correction reason">
                            <textarea
                                rows={3}
                                required
                                minLength={3}
                                placeholder="e.g. Employee forgot to clock out"
                                value={correctReason}
                                onChange={(e) => setCorrectReason(e.target.value)}
                                className="w-full rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-sm text-white placeholder:text-white/40 focus:border-amber-400 focus:outline-none"
                            />
                        </Field>

                        <div className="flex justify-end gap-2">
                            <Button
                                type="button"
                                disabled={correcting}
                                onClick={() => setCorrectingRecord(null)}
                            >
                                Cancel
                            </Button>
                            <Button type="submit" variant="gold" disabled={correcting}>
                                {correcting ? "Saving..." : "Save correction"}
                            </Button>
                        </div>
                    </form>
                )}
            </Modal>
        </div>
    );
}
