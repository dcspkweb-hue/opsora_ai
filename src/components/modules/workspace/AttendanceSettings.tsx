
"use client";

import { useCallback, useEffect, useState } from "react";

type Weekday =
    | "MONDAY"
    | "TUESDAY"
    | "WEDNESDAY"
    | "THURSDAY"
    | "FRIDAY"
    | "SATURDAY"
    | "SUNDAY";

type WorkScheduleMode =
    | "FIXED"
    | "FLEXIBLE"
    | "ROTATING"
    | "UNSCHEDULED";

type ScheduleDay = {
    id: string;
    weekday: Weekday;
    isWorkingDay: boolean;
    startTime: string | null;
    endTime: string | null;
    breakMinutes: number;
};

type WorkSchedule = {
    id: string;
    name: string;
    description: string | null;
    mode: WorkScheduleMode;
    expectedWeeklyMinutes: number | null;
    isActive: boolean;
    days: ScheduleDay[];
    _count: { employees: number };
};

type AttendancePolicy = {
    id: string;
    name: string;
    gracePeriodMinutes: number;
    earlyDepartureGraceMinutes: number;
    isActive: boolean;
    _count: { employees: number };
};

type AttendanceSettingsData = {
    id: string;
    timezone: string;
    defaultWorkScheduleId: string | null;
    defaultAttendancePolicyId: string | null;
    workSchedules: WorkSchedule[];
    attendancePolicies: AttendancePolicy[];
};

async function request<T>(
    url: string,
    options?: RequestInit,
): Promise<T> {
    const response = await fetch(url, {
        ...options,
        headers: {
            "Content-Type": "application/json",
            ...options?.headers,
        },
    });

    const data = await response.json().catch(() => null);

    if (!response.ok) {
        throw new Error(
            data?.error?.message ??
            data?.message ??
            data?.error ??
            `Request failed (${response.status})`,
        );
    }

    return data as T;
}

const inputClass =
    "w-full rounded-xl border border-white/10 bg-black/20 px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-400/50";

const buttonClass =
    "rounded-xl border border-white/10 bg-white/10 px-3 py-2 text-sm text-white transition hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-50";

const primaryButtonClass =
    "rounded-xl border border-cyan-400/30 bg-cyan-400/15 px-4 py-2.5 text-sm font-medium text-cyan-100 transition hover:bg-cyan-400/25 disabled:opacity-50";

const weekdays: Weekday[] = [
    "MONDAY",
    "TUESDAY",
    "WEDNESDAY",
    "THURSDAY",
    "FRIDAY",
    "SATURDAY",
    "SUNDAY",
];

export function AttendanceSettings({
    canManage,
}: {
    canManage: boolean;
}) {
    const [settings, setSettings] =
        useState<AttendanceSettingsData | null>(null);

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");
    const [defaultScheduleId, setDefaultScheduleId] = useState("");
    const [defaultPolicyId, setDefaultPolicyId] = useState("");

    const [editingScheduleId, setEditingScheduleId] = useState<string | null>(null);
    const [scheduleName, setScheduleName] = useState("");
    const [scheduleDescription, setScheduleDescription] = useState("");
    const [scheduleDays, setScheduleDays] = useState<
        Omit<ScheduleDay, "id">[]
    >(() =>
        weekdays.map((weekday) => ({
            weekday,
            isWorkingDay: weekday !== "SUNDAY",
            startTime: weekday !== "SUNDAY" ? "09:00" : null,
            endTime: weekday !== "SUNDAY" ? "18:00" : null,
            breakMinutes: weekday !== "SUNDAY" ? 60 : 0,
        })),
    );

    const loadData = useCallback(async () => {
        if (!canManage) {
            setLoading(false);
            return;
        }

        setError("");

        try {
            const data = await request<AttendanceSettingsData>(
                "/api/v1/settings/attendance",
            );
            setSettings(data);
            setDefaultScheduleId(data.defaultWorkScheduleId ?? "");
            setDefaultPolicyId(data.defaultAttendancePolicyId ?? "");
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to load attendance settings.",
            );
        } finally {
            setLoading(false);
        }
    }, [canManage]);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount
        void loadData();
    }, [loadData]);

    const saveDefaults = async () => {
        setSaving(true);
        setError("");
        setSuccess("");

        try {
            await request("/api/v1/settings/attendance", {
                method: "PATCH",
                body: JSON.stringify({
                    workScheduleId: defaultScheduleId || null,
                    attendancePolicyId: defaultPolicyId || null,
                }),
            });

            await loadData();
            setSuccess("Company attendance defaults updated successfully.");
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to update attendance defaults.",
            );
        } finally {
            setSaving(false);
        }
    };

    const resetScheduleForm = () => {
        setEditingScheduleId(null);
        setScheduleName("");
        setScheduleDescription("");
        setScheduleDays(
            weekdays.map((weekday) => ({
                weekday,
                isWorkingDay: weekday !== "SUNDAY",
                startTime: weekday !== "SUNDAY" ? "09:00" : null,
                endTime: weekday !== "SUNDAY" ? "18:00" : null,
                breakMinutes: weekday !== "SUNDAY" ? 60 : 0,
            })),
        );
    };

    const editSchedule = (schedule: WorkSchedule) => {
        setEditingScheduleId(schedule.id);
        setScheduleName(schedule.name);
        setScheduleDescription(schedule.description ?? "");

        setScheduleDays(
            weekdays.map((weekday) => {
                const day = schedule.days.find(
                    (item) => item.weekday === weekday,
                );

                return {
                    weekday,
                    isWorkingDay: day?.isWorkingDay ?? false,
                    startTime: day?.startTime ?? null,
                    endTime: day?.endTime ?? null,
                    breakMinutes: day?.breakMinutes ?? 0,
                };
            }),
        );
    };

    const updateScheduleDay = (
        weekday: Weekday,
        updates: Partial<Omit<ScheduleDay, "id" | "weekday">>,
    ) => {
        setScheduleDays((current) =>
            current.map((day) =>
                day.weekday === weekday
                    ? { ...day, ...updates }
                    : day,
            ),
        );
    };

    const saveSchedule = async () => {
        setSaving(true);
        setError("");
        setSuccess("");

        try {
            await request(
                editingScheduleId
                    ? `/api/v1/settings/attendance/schedules/${editingScheduleId}`
                    : "/api/v1/settings/attendance",
                {
                    method: editingScheduleId ? "PATCH" : "POST",
                    body: JSON.stringify({
                        name: scheduleName,
                        description: scheduleDescription || null,
                        mode: "FIXED",
                        expectedWeeklyMinutes: null,
                        days: scheduleDays,
                    }),
                },
            );

            await loadData();
            resetScheduleForm();

            setSuccess(
                editingScheduleId
                    ? "Work schedule updated successfully."
                    : "Work schedule created successfully.",
            );
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to save work schedule.",
            );
        } finally {
            setSaving(false);
        }
    };

    const toggleScheduleStatus = async (schedule: WorkSchedule) => {
        setSaving(true);
        setError("");
        setSuccess("");

        try {
            await request(
                `/api/v1/settings/attendance/schedules/${schedule.id}/status`,
                {
                    method: "PATCH",
                    body: JSON.stringify({
                        isActive: !schedule.isActive,
                    }),
                },
            );

            await loadData();

            setSuccess(
                schedule.isActive
                    ? "Work schedule deactivated successfully."
                    : "Work schedule activated successfully.",
            );
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to update work schedule status.",
            );
        } finally {
            setSaving(false);
        }
    };
    if (!canManage) {
        return (
            <p className="text-sm text-white/50">
                Only company owners and admins can manage attendance settings.
            </p>
        );
    }

    if (loading) {
        return (
            <p className="text-sm text-white/50">
                Loading attendance settings...
            </p>
        );
    }

    if (!settings) {
        return (
            <div className="space-y-3">
                <p className="text-sm text-red-300">
                    {error || "Unable to load attendance settings."}
                </p>
                <button
                    type="button"
                    className={buttonClass}
                    onClick={() => void loadData()}
                >
                    Retry
                </button>
            </div>
        );
    }

    return (
        <div className="space-y-5">
            <div>
                <h3 className="text-lg font-semibold text-white">
                    Attendance settings
                </h3>
                <p className="mt-1 text-sm text-white/50">
                    Manage company work schedules, attendance policies and defaults.
                </p>
                <p className="mt-1 text-xs text-white/40">
                    Timezone: {settings.timezone}
                </p>
            </div>

            {error && (
                <div className="rounded-xl border border-red-400/20 bg-red-400/10 p-3 text-sm text-red-200">
                    {error}
                </div>
            )}

            {success && (
                <div className="rounded-xl border border-emerald-400/20 bg-emerald-400/10 p-3 text-sm text-emerald-200">
                    {success}
                </div>
            )}

            <section className="rounded-xl border border-white/10 bg-white/[0.025] p-4">
                <h4 className="font-semibold text-white">
                    Company defaults
                </h4>
                <p className="mt-1 text-sm text-white/45">
                    Choose the default work schedule and attendance policy for the company.
                </p>

                <div className="mt-4 grid gap-4 md:grid-cols-2">
                    <label className="block space-y-2">
                        <span className="text-sm text-white/70">
                            Default work schedule
                        </span>
                        <select
                            className={inputClass}
                            value={defaultScheduleId}
                            onChange={(event) =>
                                setDefaultScheduleId(event.target.value)
                            }
                        >
                            <option value="">Not configured</option>
                            {settings.workSchedules
                                .filter((item) => item.isActive)
                                .map((item) => (
                                    <option key={item.id} value={item.id}>
                                        {item.name}
                                    </option>
                                ))}
                        </select>
                    </label>

                    <label className="block space-y-2">
                        <span className="text-sm text-white/70">
                            Default attendance policy
                        </span>
                        <select
                            className={inputClass}
                            value={defaultPolicyId}
                            onChange={(event) =>
                                setDefaultPolicyId(event.target.value)
                            }
                        >
                            <option value="">Not configured</option>
                            {settings.attendancePolicies
                                .filter((item) => item.isActive)
                                .map((item) => (
                                    <option key={item.id} value={item.id}>
                                        {item.name}
                                    </option>
                                ))}
                        </select>
                    </label>
                </div>

                <div className="mt-4 flex justify-end">
                    <button
                        type="button"
                        className={primaryButtonClass}
                        disabled={saving}
                        onClick={() => void saveDefaults()}
                    >
                        {saving ? "Saving..." : "Save company defaults"}
                    </button>
                </div>
            </section>

            <section className="rounded-xl border border-white/10 bg-white/[0.025] p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h4 className="font-semibold text-white">
                            Work schedules
                        </h4>
                        <p className="mt-1 text-sm text-white/45">
                            {settings.workSchedules.length} schedule(s) configured.
                        </p>
                    </div>

                    <button
                        type="button"
                        className={primaryButtonClass}
                        onClick={resetScheduleForm}
                    >
                        Create schedule
                    </button>
                </div>

                <div className="mt-4 space-y-3">
                    {settings.workSchedules.map((schedule) => (
                        <div
                            key={schedule.id}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 p-3"
                        >
                            <div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <p className="text-sm font-medium text-white">
                                        {schedule.name}
                                    </p>
                                    <span className={`rounded-full px-2 py-0.5 text-xs ${schedule.isActive
                                        ? "bg-emerald-400/10 text-emerald-300"
                                        : "bg-white/10 text-white/45"
                                        }`}>
                                        {schedule.isActive ? "Active" : "Inactive"}
                                    </span>
                                </div>

                                <p className="mt-1 text-xs text-white/45">
                                    {schedule.days.filter((day) => day.isWorkingDay).length} working days
                                    {" · "}
                                    {schedule._count.employees} assigned employees
                                </p>
                            </div>

                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    className={buttonClass}
                                    onClick={() => editSchedule(schedule)}
                                >
                                    Edit
                                </button>

                                <button
                                    type="button"
                                    className={buttonClass}
                                    disabled={saving}
                                    onClick={() => void toggleScheduleStatus(schedule)}
                                >
                                    {schedule.isActive ? "Deactivate" : "Activate"}
                                </button>
                            </div>
                        </div>
                    ))}
                </div>

                <div className="mt-5 border-t border-white/10 pt-5">
                    <h5 className="font-semibold text-white">
                        {editingScheduleId ? "Edit work schedule" : "Create work schedule"}
                    </h5>

                    <div className="mt-4 grid gap-4 md:grid-cols-2">
                        <label className="block space-y-2">
                            <span className="text-sm text-white/70">Schedule name</span>
                            <input
                                className={inputClass}
                                value={scheduleName}
                                onChange={(event) => setScheduleName(event.target.value)}
                                placeholder="e.g. Standard Office Schedule"
                                maxLength={100}
                            />
                        </label>

                        <label className="block space-y-2">
                            <span className="text-sm text-white/70">Description</span>
                            <input
                                className={inputClass}
                                value={scheduleDescription}
                                onChange={(event) => setScheduleDescription(event.target.value)}
                                placeholder="Optional description"
                                maxLength={500}
                            />
                        </label>
                    </div>

                    <div className="mt-5 space-y-3">
                        <h6 className="text-sm font-medium text-white">
                            Weekly working hours
                        </h6>

                        {scheduleDays.map((day) => (
                            <div
                                key={day.weekday}
                                className="grid gap-3 rounded-xl border border-white/10 p-3 md:grid-cols-[120px_100px_1fr_1fr_120px] md:items-center"
                            >
                                <span className="text-sm font-medium text-white">
                                    {day.weekday.charAt(0) + day.weekday.slice(1).toLowerCase()}
                                </span>

                                <label className="flex items-center gap-2 text-xs text-white/65">
                                    <input
                                        type="checkbox"
                                        checked={day.isWorkingDay}
                                        onChange={(event) => {
                                            const isWorkingDay = event.target.checked;
                                            updateScheduleDay(day.weekday, {
                                                isWorkingDay,
                                                startTime: isWorkingDay ? "09:00" : null,
                                                endTime: isWorkingDay ? "18:00" : null,
                                                breakMinutes: isWorkingDay ? 60 : 0,
                                            });
                                        }}
                                    />
                                    Working day
                                </label>

                                {day.isWorkingDay ? (
                                    <>
                                        <label className="block space-y-1">
                                            <span className="text-xs text-white/45">Start</span>
                                            <input
                                                type="time"
                                                className={inputClass}
                                                value={day.startTime ?? ""}
                                                onChange={(event) =>
                                                    updateScheduleDay(day.weekday, {
                                                        startTime: event.target.value || null,
                                                    })
                                                }
                                            />
                                        </label>

                                        <label className="block space-y-1">
                                            <span className="text-xs text-white/45">End</span>
                                            <input
                                                type="time"
                                                className={inputClass}
                                                value={day.endTime ?? ""}
                                                onChange={(event) =>
                                                    updateScheduleDay(day.weekday, {
                                                        endTime: event.target.value || null,
                                                    })
                                                }
                                            />
                                        </label>

                                        <label className="block space-y-1">
                                            <span className="text-xs text-white/45">Break (minutes)</span>
                                            <input
                                                type="number"
                                                min={0}
                                                max={720}
                                                className={inputClass}
                                                value={day.breakMinutes}
                                                onChange={(event) =>
                                                    updateScheduleDay(day.weekday, {
                                                        breakMinutes: Number(event.target.value),
                                                    })
                                                }
                                            />
                                        </label>
                                    </>
                                ) : (
                                    <span className="text-xs text-white/40 md:col-span-3">
                                        Rest day
                                    </span>
                                )}
                            </div>
                        ))}
                    </div>

                    <div className="mt-5 flex flex-wrap justify-end gap-2">
                        {editingScheduleId && (
                            <button
                                type="button"
                                className={buttonClass}
                                disabled={saving}
                                onClick={resetScheduleForm}
                            >
                                Cancel
                            </button>
                        )}

                        <button
                            type="button"
                            className={primaryButtonClass}
                            disabled={saving || scheduleName.trim().length < 2}
                            onClick={() => void saveSchedule()}
                        >
                            {saving
                                ? "Saving..."
                                : editingScheduleId
                                    ? "Update schedule"
                                    : "Create schedule"}
                        </button>
                    </div>
                </div>
            </section>

            <section className="rounded-xl border border-white/10 bg-white/[0.025] p-4">
                <h4 className="font-semibold text-white">
                    Attendance policies
                </h4>
                <p className="mt-1 text-sm text-white/45">
                    {settings.attendancePolicies.length} policy/policies configured.
                </p>
            </section>

            <div className="flex justify-end">
                <button
                    type="button"
                    className={buttonClass}
                    onClick={() => void loadData()}
                >
                    Refresh attendance settings
                </button>
            </div>
        </div>
    );
}
