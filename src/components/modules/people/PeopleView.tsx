"use client";

import { useMemo, useState, useEffect } from "react";
import { useServerState } from "@/lib/use-server-state";
import { CheckCircle2, FileWarning, FileX2, Search, Sparkles, UserPlus } from "lucide-react";
import type { LeaveRequest, Person } from "@/modules/people/types";
import { GlassCard } from "@/components/ui/GlassCard";
import { Badge, Button } from "@/components/ui/primitives";
import { Avatar, Empty, Field, Input, Modal, Progress, Select, Stars, Tabs, Textarea, useToast, useConfirm } from "@/components/ui/kit";
import { cn, formatPKR } from "@/lib/utils";

const tabs = [
  { id: "directory", label: "Directory" },
  { id: "leave", label: "Leave" },
  { id: "documents", label: "Documents" },
] as const;
type TabId = (typeof tabs)[number]["id"];
const profileTabs = [
  { id: "overview", label: "Overview" },
  { id: "documents", label: "Documents" },
  { id: "pay", label: "Pay" },
  { id: "job-description", label: "Job Description" },
] as const;

const getProfileTabs = (
  canSeePay: boolean,
  canManageAttendanceSettings: boolean,
) =>
  [
    ...profileTabs.filter((tab) => tab.id !== "pay" || canSeePay),
    ...(canManageAttendanceSettings
      ? [{ id: "attendance" as const, label: "Attendance" }]
      : []),
  ];

const statusTone = { Active: "green", "On leave": "gold", Probation: "navy", Exited: "red" } as const;

// export function PeopleView({ people: initial, leave: initialLeave, canSeePay = true }: { people: Person[]; leave: LeaveRequest[]; canSeePay?: boolean }) {
type OrganizationOption = {
  id: string;
  name: string;
};

type JobDescription = {
  id: string;
  employeeId: string;
  title: string;
  summary: string | null;
  responsibilities: string | null;
  qualifications: string | null;
  requiredSkills: string | null;
  experienceRequirements: string | null;
  performanceExpectations: string | null;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  publishedAt: string | null;
};

type AttendanceSettingsOptions = {
  defaultWorkScheduleId: string | null;
  defaultAttendancePolicyId: string | null;
  workSchedules: {
    id: string;
    name: string;
    isActive: boolean;
  }[];
  attendancePolicies: {
    id: string;
    name: string;
    isActive: boolean;
    gracePeriodMinutes: number;
    earlyDepartureGraceMinutes: number;
  }[];
};

export function PeopleView({
  people: initial,
  leave: initialLeave,
  canSeePay = true,
  canManageLeave,
  canManageEmployees,
  canManageAttendanceSettings,
  locations,
  departments,
}: {
  people: Person[];
  leave: LeaveRequest[];
  canSeePay?: boolean;
  canManageLeave: boolean;
  canManageEmployees: boolean;
  canManageAttendanceSettings: boolean;
  locations: OrganizationOption[];
  departments: OrganizationOption[];
}) {
  const toast = useToast();
  const [tab, setTab] = useState<TabId>("directory");
  const [people, setPeople] = useServerState(initial);
  const [leave, setLeave] = useServerState(initialLeave);
  const [q, setQ] = useState("");
  const [branch, setBranch] = useState("All");
  const [dept, setDept] = useState("All");
  const [selectedId, setSelectedId] = useState(initial[0]?.id);
  const [ptab, setPtab] = useState<
    (typeof profileTabs)[number]["id"] | "attendance"
  >("overview");
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(false);
  const [applyingLeave, setApplyingLeave] = useState(false);
  const [decidingId, setDecidingId] = useState<string | null>(null);

  const [jobDescription, setJobDescription] = useState<JobDescription | null>(null);
  const [jdLoading, setJdLoading] = useState(false);
  const [jdError, setJdError] = useState("");
  const [attendanceOptions, setAttendanceOptions] =
    useState<AttendanceSettingsOptions | null>(null);
  const [attendanceLoading, setAttendanceLoading] = useState(false);
  const [attendanceSaving, setAttendanceSaving] = useState(false);
  const [attendanceError, setAttendanceError] = useState("");
  const [attendanceSuccess, setAttendanceSuccess] = useState("");
  const [selectedWorkScheduleId, setSelectedWorkScheduleId] = useState("");
  const [selectedAttendancePolicyId, setSelectedAttendancePolicyId] = useState("");

  const branches = useMemo(() => ["All", ...new Set(people.map((p) => p.branch))], [people]);
  const depts = useMemo(() => ["All", ...new Set(people.map((p) => p.department))], [people]);
  const filtered = people.filter(
    (p) => (branch === "All" || p.branch === branch) && (dept === "All" || p.department === dept) && `${p.name} ${p.jobTitle} ${p.phone}`.toLowerCase().includes(q.toLowerCase()),
  );
  const selected = people.find((p) => p.id === selectedId) ?? filtered[0];
  const pending = leave.filter((l) => l.status === "Pending");

  // const decide = (id: string, status: LeaveRequest["status"]) => {
  //   setLeave((all) => all.map((l) => (l.id === id ? { ...l, status } : l)));
  //   toast(`Leave ${status.toLowerCase()} · employee notified`);
  // };

  useEffect(() => {
    if (!selected || ptab !== "job-description") return;

    let cancelled = false;

    async function loadJobDescription() {
      setJdLoading(true);
      setJdError("");
      setJobDescription(null);

      try {
        const response = await fetch(
          `/api/v1/employees/${encodeURIComponent(selected.id)}/job-description`,
        );

        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.error || "Unable to load job description.");
        }

        if (!cancelled) {
          setJobDescription(result);
        }
      } catch (error) {
        if (!cancelled) {
          setJdError(
            error instanceof Error
              ? error.message
              : "Unable to load job description.",
          );
        }
      } finally {
        if (!cancelled) setJdLoading(false);
      }
    }

    loadJobDescription();

    return () => {
      cancelled = true;
    };
  }, [selected?.id, ptab]);

  useEffect(() => {
    if (!selected || ptab !== "attendance" || !canManageAttendanceSettings) {
      return;
    }

    let cancelled = false;

    async function loadAttendanceSettings() {
      setAttendanceLoading(true);
      setAttendanceError("");
      setAttendanceSuccess("");
      setAttendanceOptions(null);

      setSelectedWorkScheduleId(selected.workScheduleId ?? "");
      setSelectedAttendancePolicyId(selected.attendancePolicyId ?? "");

      try {
        const response = await fetch("/api/v1/settings/attendance");
        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.error || "Unable to load attendance settings.");
        }

        if (!cancelled) {
          setAttendanceOptions(result);
        }
      } catch (error) {
        if (!cancelled) {
          setAttendanceError(
            error instanceof Error
              ? error.message
              : "Unable to load attendance settings.",
          );
        }
      } finally {
        if (!cancelled) setAttendanceLoading(false);
      }
    }

    loadAttendanceSettings();

    return () => {
      cancelled = true;
    };
  }, [selected?.id, ptab, canManageAttendanceSettings]);

  const decide = async (
    id: string,
    status: LeaveRequest["status"],
  ) => {
    if (decidingId) return;

    setDecidingId(id);

    try {
      const response = await fetch(
        `/api/v1/leaves/${encodeURIComponent(id)}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            status: status === "Approved" ? "APPROVED" : "REJECTED",
          }),
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "Unable to update leave request.",
        );
      }

      setLeave((all) =>
        all.map((request) =>
          request.id === id
            ? { ...request, status }
            : request,
        ),
      );

      toast(`Leave ${status.toLowerCase()} successfully`);
    } catch (error) {
      toast(
        error instanceof Error
          ? error.message
          : "Unable to update leave request.",
      );
    } finally {
      setDecidingId(null);
    }
  };

  const saveAttendanceSettings = async () => {
    if (!selected || attendanceSaving) return;

    setAttendanceSaving(true);
    setAttendanceError("");
    setAttendanceSuccess("");

    try {
      const response = await fetch(
        `/api/v1/employees/${encodeURIComponent(selected.id)}/attendance-settings`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            workScheduleId: selectedWorkScheduleId || null,
            attendancePolicyId: selectedAttendancePolicyId || null,
          }),
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to save attendance settings.");
      }

      setPeople((current) =>
        current.map((person) =>
          person.id === selected.id
            ? {
              ...person,
              workScheduleId: selectedWorkScheduleId || null,
              attendancePolicyId: selectedAttendancePolicyId || null,
            }
            : person,
        ),
      );

      setAttendanceSuccess("Attendance settings saved successfully.");
      toast("Attendance settings updated");
    } catch (error) {
      setAttendanceError(
        error instanceof Error
          ? error.message
          : "Unable to save attendance settings.",
      );
    } finally {
      setAttendanceSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs tabs={tabs.map((t) => (t.id === "leave" ? { ...t, count: pending.length } : t))} value={tab} onChange={setTab} />
        {canManageEmployees && (
          <div className="flex gap-2">
            <Button variant="glass" className="!bg-silk !text-navy-900" onClick={() => setAdding(true)}>
              <UserPlus size={15} /> Add employee
            </Button>
          </div>
        )}
      </div>

      {tab === "directory" && (
        <div className="grid grid-cols-12 gap-4">
          <GlassCard className="col-span-12 xl:col-span-8" delay={80} bodyClassName="space-y-3">
            <div className="flex flex-wrap gap-2">
              <label className="relative min-w-[200px] flex-1">
                <Search size={15} className="absolute left-3.5 top-3 text-white/60" />
                <Input aria-label="Search people" placeholder="Search name, role, phone…" value={q} onChange={(e) => setQ(e.target.value)} className="!pl-10" />
              </label>
              <Select aria-label="Branch" value={branch} onChange={(e) => setBranch(e.target.value)} className="min-w-[140px] flex-1 sm:!w-40 sm:flex-none">
                {branches.map((b) => <option key={b} value={b}>{b === "All" ? "All branches" : b}</option>)}
              </Select>
              <Select aria-label="Department" value={dept} onChange={(e) => setDept(e.target.value)} className="min-w-[140px] flex-1 sm:!w-44 sm:flex-none">
                {depts.map((d) => <option key={d} value={d}>{d === "All" ? "All departments" : d}</option>)}
              </Select>
            </div>
            {/* Phones: one card per person instead of a sideways-scrolling table. */}
            <ul className="space-y-2 sm:hidden">
              {filtered.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(p.id)}
                    className={cn(
                      "w-full rounded-2xl border border-white/[0.08] bg-silk/70 p-3 text-left transition hover:border-gold-400/50",
                      selected?.id === p.id && "border-gold-400/70 bg-gold-400/[0.08]",
                    )}
                  >
                    <span className="flex items-center gap-3">
                      <Avatar name={p.name} size={36} src={p.avatarUrl} />
                      <span className="min-w-0 flex-1 leading-tight">
                        <b className="block truncate">{p.name}</b>
                        <span className="block truncate text-xs text-white/70">{p.jobTitle}</span>
                      </span>
                      <Badge tone={statusTone[p.status]}>{p.status}</Badge>
                    </span>
                    <span className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1 border-t border-white/[0.06] pt-2.5 text-xs">
                      <span className="text-white/60">Branch</span>
                      <span className="truncate text-right text-white/90">{p.branch}</span>
                      <span className="text-white/60">Department</span>
                      <span className="truncate text-right text-white/90">{p.department}</span>
                      <span className="text-white/60">Joined</span>
                      <span className="text-right tabular-nums text-white/90">{new Date(p.joined).toLocaleDateString("en-GB", { month: "short", year: "numeric" })}</span>
                      {p.phone && <><span className="text-white/60">Phone</span><span className="truncate text-right text-white/90">{p.phone}</span></>}
                    </span>
                  </button>
                </li>
              ))}
              {filtered.length === 0 && <li><Empty text="No one matches these filters." /></li>}
            </ul>
            <div className="hidden overflow-x-auto sm:block">
              <table className="w-full min-w-[640px] text-sm">
                <thead>
                  <tr className="text-left text-xs text-white/65">
                    {["Name", "Job title", "Branch", "Department", "Joined", "Status"].map((h) => <th key={h} className="px-3 pb-2 font-medium">{h}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((p) => (
                    <tr
                      key={p.id}
                      onClick={() => setSelectedId(p.id)}
                      className={cn("cursor-pointer border-t border-white/[0.06] transition hover:bg-white/[0.05]", selected?.id === p.id && "bg-white/[0.08]")}
                    >
                      <td className="px-3 py-2.5">
                        <span className="flex items-center gap-2.5">
                          <Avatar name={p.name} size={30} src={p.avatarUrl} />
                          <span className="leading-tight"><b className="block">{p.name}</b><span className="text-xs text-white/65">{p.phone}</span></span>
                        </span>
                      </td>
                      <td className={cellCls(p.jobTitle)}>{p.jobTitle}</td>
                      <td className={cellCls(p.branch)}>{p.branch}</td>
                      <td className={cellCls(p.department)}>{p.department}</td>
                      <td className="whitespace-nowrap px-3 py-2.5 tabular-nums text-white/70">{new Date(p.joined).toLocaleDateString("en-GB", { month: "short", year: "numeric" })}</td>
                      <td className="px-3 py-2.5"><Badge tone={statusTone[p.status]}>{p.status}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {filtered.length === 0 && <Empty text="No one matches these filters." />}
            </div>
            <p className="text-xs text-white/65">Showing {filtered.length} of {people.length}</p>
          </GlassCard>

          {selected && (
            <GlassCard className="col-span-12 xl:col-span-4" delay={160} bodyClassName="space-y-4">
              <div className="flex items-center gap-3">
                <Avatar name={selected.name} size={56} src={selected.avatarUrl} />
                <div>
                  <h3 className="text-lg font-semibold">{selected.name}</h3>
                  <p className="text-xs text-white/70">{selected.jobTitle} · {selected.branch}</p>
                </div>
              </div>
              {/* <Tabs tabs={profileTabs} value={ptab} onChange={setPtab} /> */}
              <Tabs
                tabs={getProfileTabs(canSeePay, canManageAttendanceSettings)}
                value={ptab}
                onChange={setPtab}
              />
              {ptab === "overview" && (
                <div className="grid grid-cols-2 gap-2.5 text-sm">
                  <Info label="Manager" value={selected.manager} />
                  <Info
                    label="Leave left"
                    value={selected.leaveLeft === null ? "Not available" : `${selected.leaveLeft} days`}
                  />
                  <Info
                    label="Attendance"
                    value={selected.attendance === null ? "Not available" : `${selected.attendance}%`}
                  />
                  <Info
                    label="Rating"
                    value={selected.rating === null ? "Not rated" : <Stars value={Math.round(selected.rating)} size={13} />}
                  />
                  <Info label="Email" value={selected.email || "Not provided"} wide />
                </div>

              )}
              {ptab === "documents" && (
                <div className="space-y-3">
                  {canManageEmployees && (
                    <form
                      className="flex flex-wrap items-center gap-2"
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const form = e.currentTarget;
                        const input = form.elements.namedItem("docKind") as HTMLInputElement;
                        const kind = input?.value.trim();
                        if (!kind) return;
                        try {
                          const res = await fetch(`/api/v1/employees/${encodeURIComponent(selected.id)}/documents`, {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ kind }),
                          });
                          const doc = await res.json();
                          if (!res.ok) throw new Error(doc?.error ?? "Failed to request document");
                          setPeople((prev) =>
                            prev.map((p) =>
                              p.id === selected.id
                                ? {
                                    ...p,
                                    documents: [
                                      ...p.documents,
                                      { id: doc.id, name: doc.kind, status: "missing", note: "Requested" },
                                    ],
                                  }
                                : p,
                            ),
                          );
                          input.value = "";
                          toast(`Requested ${kind} from ${selected.name}`);
                        } catch (err) {
                          toast(err instanceof Error ? err.message : "Failed to request document");
                        }
                      }}
                    >
                      <Input name="docKind" placeholder="Request document (e.g. CNIC copy, Contract)" className="flex-1 min-w-[200px]" />
                      <Button type="submit" variant="gold" className="px-3 py-1.5 text-xs">Request document</Button>
                    </form>
                  )}
                  {selected.documents.length > 0 ? (
                    <DocList
                      docs={selected.documents}
                      employeeId={selected.id}
                      canDelete={canManageEmployees}
                      onUploaded={(docId, name, fileUrl) => {
                        setPeople((prev) =>
                          prev.map((p) =>
                            p.id === selected.id
                              ? {
                                  ...p,
                                  documents: p.documents.map((d) =>
                                    d.id === docId || d.name === name
                                      ? { ...d, status: "ok", note: "Uploaded", fileUrl }
                                      : d,
                                  ),
                                }
                              : p,
                          ),
                        );
                        toast("Document uploaded");
                      }}
                      onDeleted={(docId) => {
                        setPeople((prev) =>
                          prev.map((p) =>
                            p.id === selected.id
                              ? {
                                  ...p,
                                  documents: p.documents.filter((d) => d.id !== docId),
                                }
                              : p,
                          ),
                        );
                        toast("Document deleted");
                      }}
                    />
                  ) : (
                    <Empty text="No employee documents found." />
                  )}
                </div>
              )}

              {ptab === "job-description" && (
                <JobDescriptionPanel
                  employeeId={selected.id}
                  employeeName={selected.name}
                  canManage={canManageEmployees}
                  jobDescription={jobDescription}
                  loading={jdLoading}
                  error={jdError}
                  onChange={setJobDescription}
                  toast={toast}
                />
              )}
              {ptab === "pay" && (
                <div className="space-y-2 text-sm">
                  {canSeePay ? (
                    <>
                      <Info
                        label="Monthly salary"
                        value={
                          selected.salaryPKR === null
                            ? "Not recorded"
                            : formatPKR(selected.salaryPKR)
                        }
                      />
                      <Info label="EOBI (employee 1%)" value="Calculated on payroll run" />
                    </>
                  ) : (
                    <p className="text-white/70">Only admins can see pay.</p>
                  )}
                </div>
              )}
              {ptab === "attendance" && canManageAttendanceSettings && (
                <div className="space-y-4 text-sm">
                  {attendanceLoading ? (
                    <p className="text-white/55">Loading attendance settings…</p>
                  ) : attendanceError && !attendanceOptions ? (
                    <p className="text-red-300">{attendanceError}</p>
                  ) : attendanceOptions ? (
                    <>
                      <div className="space-y-1">
                        <label className="text-xs text-white/60">Work schedule</label>
                        <Select
                          aria-label="Work schedule"
                          value={selectedWorkScheduleId}
                          onChange={(e) => setSelectedWorkScheduleId(e.target.value)}
                          className="w-full"
                        >
                          <option value="">Company default</option>
                          {attendanceOptions.workSchedules
                            .filter((schedule) => schedule.isActive)
                            .map((schedule) => (
                              <option key={schedule.id} value={schedule.id}>
                                {schedule.name}
                                {schedule.id === attendanceOptions.defaultWorkScheduleId
                                  ? " (Default)"
                                  : ""}
                              </option>
                            ))}
                        </Select>
                      </div>

                      <div className="space-y-1">
                        <label className="text-xs text-white/60">Attendance policy</label>
                        <Select
                          aria-label="Attendance policy"
                          value={selectedAttendancePolicyId}
                          onChange={(e) => setSelectedAttendancePolicyId(e.target.value)}
                          className="w-full"
                        >
                          <option value="">Company default</option>
                          {attendanceOptions.attendancePolicies
                            .filter((policy) => policy.isActive)
                            .map((policy) => (
                              <option key={policy.id} value={policy.id}>
                                {policy.name}
                                {policy.id === attendanceOptions.defaultAttendancePolicyId
                                  ? " (Default)"
                                  : ""}
                              </option>
                            ))}
                        </Select>
                      </div>

                      <p className="text-xs text-white/45">
                        Company default means this employee inherits the company&apos;s default settings.
                      </p>

                      {attendanceError && (
                        <p className="text-red-300">{attendanceError}</p>
                      )}
                      {attendanceSuccess && (
                        <p className="text-emerald-300">{attendanceSuccess}</p>
                      )}

                      <Button
                        className="w-full"
                        onClick={saveAttendanceSettings}
                        disabled={attendanceSaving}
                      >
                        {attendanceSaving ? "Saving…" : "Save attendance settings"}
                      </Button>
                    </>
                  ) : null}
                </div>
              )}
              {canManageEmployees && (
                <div className="flex gap-2">
                  <Button
                    className="px-3 py-1.5 text-xs"
                    onClick={() => setEditing(true)}
                  >
                    Edit
                  </Button>
                </div>
              )}
            </GlassCard>
          )}
        </div>
      )}

      {tab === "leave" && (
        <GlassCard
          delay={80}
          title="Leave requests"
          action={
            <div className="flex items-center gap-2">
              <Badge tone="gold">{pending.length} pending</Badge>
              <Button variant="gold" className="px-3 py-1.5 text-xs" onClick={() => setApplyingLeave(true)}>
                Apply for leave
              </Button>
            </div>
          }
        >
          <div className="space-y-2">
            {leave.length === 0 && (
              <Empty text="No leave requests found." />
            )}
            {leave.map((l) => (
              <div key={l.id} className="glass-inset flex flex-wrap items-center gap-3 rounded-2xl p-3">
                <Avatar name={l.employee} size={34} />
                <div className="min-w-[180px] flex-1">
                  <b className="text-sm">{l.employee}</b>
                  <p className="text-xs text-white/70">{l.type} · {l.from} → {l.to} · {l.days} day{l.days > 1 ? "s" : ""} · {l.reason}</p>
                </div>
                {/* {l.status === "Pending" ? (
                  <div className="flex gap-2">
                    <Button className="px-3 py-1.5 text-xs" onClick={() => decide(l.id, "Rejected")}>Reject</Button>
                    <Button variant="gold" className="px-3 py-1.5 text-xs" onClick={() => decide(l.id, "Approved")}>Approve</Button>
                  </div>
                ) : (
                  <Badge tone={l.status === "Approved" ? "green" : "red"}>{l.status}</Badge>
                )} */}
                {l.status === "Pending" && canManageLeave ? (
                  <div className="flex gap-2">
                    <Button
                      className="px-3 py-1.5 text-xs"
                      disabled={decidingId !== null}
                      onClick={() => decide(l.id, "Rejected")}
                    >
                      {decidingId === l.id ? "Saving..." : "Reject"}
                    </Button>

                    <Button
                      variant="gold"
                      className="px-3 py-1.5 text-xs"
                      disabled={decidingId !== null}
                      onClick={() => decide(l.id, "Approved")}
                    >
                      {decidingId === l.id ? "Saving..." : "Approve"}
                    </Button>
                  </div>
                ) : (
                  <Badge
                    tone={
                      l.status === "Pending"
                        ? "gold"
                        : l.status === "Approved"
                          ? "green"
                          : "red"
                    }
                  >
                    {l.status}
                  </Badge>
                )}
              </div>
            ))}
          </div>
        </GlassCard>
      )}
      {tab === "documents" && (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {people.filter((p) => p.documents.length > 0).length > 0 ? (
            people
              .filter((p) => p.documents.length > 0)
              .map((p, i) => (
                <GlassCard
                  key={p.id}
                  delay={70 * i}
                  title={p.name}
                  icon={<FileWarning size={15} />}
                >
                  <DocList docs={p.documents} />
                </GlassCard>
              ))
          ) : (
            <div className="col-span-full">
              <Empty text="No employee documents found." />
            </div>
          )}
        </div>
      )}


      {canManageEmployees && (
        <AddEmployee
          open={adding}
          onClose={() => setAdding(false)}
          locations={locations}
          departments={departments}
          canSeePay={canSeePay}
          onSave={(p) => {
            setPeople((all) => [p, ...all]);
            setSelectedId(p.id);
            setBranch("All");
            setDept("All");
            setQ("");
            setTab("directory");
            setAdding(false);
            toast(`${p.name} added successfully`);
          }}
        />
      )}

      {canManageEmployees && selected && (
        <EditEmployee
          key={selected.id}
          open={editing}
          onClose={() => setEditing(false)}
          person={selected}
          people={people}
          locations={locations}
          departments={departments}
          canSeePay={canSeePay}
          onSave={(updatedPerson) => {
            setPeople((all) =>
              all.map((person) =>
                person.id === updatedPerson.id ? updatedPerson : person,
              ),
            );

            setSelectedId(updatedPerson.id);
            setEditing(false);
            toast(`${updatedPerson.name} updated successfully`);
          }}
        />
      )}
      <ApplyLeaveModal
        open={applyingLeave}
        onClose={() => setApplyingLeave(false)}
        onCreated={(newReq) => {
          setLeave((prev) => [newReq, ...prev]);
          setApplyingLeave(false);
          toast("Leave request submitted");
        }}
      />

    </div>
  );
}

function Info({ label, value, wide }: { label: string; value: React.ReactNode; wide?: boolean }) {
  return (
    <div className={cn("glass-inset rounded-xl px-3 py-2.5", wide && "col-span-2")}>
      <div className="text-[11px] text-white/65">{label}</div>
      <div className="mt-0.5 truncate font-medium">{value}</div>
    </div>
  );
}

/** Directory cells: keep values on one line, and fade the "not set yet" placeholders. */
const unsetValues = new Set(["Not specified", "Not assigned"]);
function cellCls(value: string) {
  return cn("whitespace-nowrap px-3 py-2.5", unsetValues.has(value) ? "text-xs italic text-white/50" : "text-white/90");
}

function DocList({
  docs,
  employeeId,
  canDelete,
  onUploaded,
  onDeleted,
}: {
  docs: Person["documents"];
  employeeId?: string;
  canDelete?: boolean;
  onUploaded?: (docId: string | undefined, name: string, fileUrl?: string) => void;
  onDeleted?: (docId: string) => void;
}) {
  return (
    <ul className="space-y-2 text-sm">
      {docs.map((d) => (
        <li key={d.id ?? d.name} className="glass-inset flex items-center gap-2 rounded-xl p-2.5">
          {d.status === "ok" ? <CheckCircle2 size={16} className="text-emerald-300" /> : d.status === "expiring" ? <FileWarning size={16} className="text-gold-700" /> : <FileX2 size={16} className="text-red-300" />}
          <span className="flex-1">{d.name}</span>
          <span className="text-xs text-white/65">{d.note ?? (d.status === "missing" ? "Missing" : "On file")}</span>
          {d.fileUrl && (
            <a
              href={d.fileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg border border-white/15 bg-white/10 px-2.5 py-1 text-xs font-medium text-white hover:bg-white/15"
            >
              View
            </a>
          )}
          {employeeId && d.id && d.status === "missing" && (
            <label className="cursor-pointer rounded-lg border border-white/15 bg-white/10 px-2.5 py-1 text-xs font-medium text-white hover:bg-white/15">
              Upload
              <input
                type="file"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  try {
                    const formData = new FormData();
                    formData.append("file", file);
                    const res = await fetch(
                      `/api/v1/employees/${encodeURIComponent(employeeId)}/documents/${encodeURIComponent(d.id!)}`,
                      {
                        method: "PATCH",
                        body: formData,
                      },
                    );
                    const body = await res.json();
                    if (!res.ok) throw new Error(body?.error ?? "Upload failed");
                    onUploaded?.(d.id, d.name, body?.fileUrl);
                  } catch {
                    // handled by parent
                  }
                }}
              />
            </label>
          )}
          {employeeId && d.id && canDelete && (
            <button
              type="button"
              className="rounded-lg border border-red-400/25 bg-red-500/10 px-2.5 py-1 text-xs font-medium text-red-200 hover:bg-red-500/20"
              onClick={async () => {
                try {
                  const res = await fetch(
                    `/api/v1/employees/${encodeURIComponent(employeeId)}/documents/${encodeURIComponent(d.id!)}`,
                    { method: "DELETE" },
                  );
                  if (!res.ok) return;
                  onDeleted?.(d.id!);
                } catch {
                  // ignore
                }
              }}
            >
              Delete
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}


function AddEmployee({
  open,
  onClose,
  onSave,
  locations,
  departments,
  canSeePay,
}: {
  open: boolean;
  onClose: () => void;
  onSave: (person: Person) => void;
  locations: OrganizationOption[];
  departments: OrganizationOption[];
  canSeePay: boolean;
}) {
  const [f, setF] = useState({
    name: "",
    email: "",
    jobTitle: "",
    locationId: "",
    departmentId: "",
    phone: "",
    salary: "",
  });

  const [progress, setProgress] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");

    const nameParts = f.name.trim().split(/\s+/);
    const firstName = nameParts[0];
    const lastName = nameParts.slice(1).join(" ");

    if (!firstName || !lastName) {
      setError("Please enter the employee's first and last name.");
      return;
    }

    if (f.salary && (!Number.isSafeInteger(Number(f.salary)) || Number(f.salary) < 0)) {
      setError("Please enter a valid monthly salary.");
      return;
    }

    setLoading(true);

    try {
      const payload = {
        firstName,
        lastName,
        email: f.email.trim() || undefined,
        phone: f.phone.trim() || undefined,
        jobTitle: f.jobTitle.trim() || undefined,
        locationId: f.locationId || null,
        departmentId: f.departmentId || null,
        ...(canSeePay
          ? { monthlySalary: f.salary ? Number(f.salary) : null }
          : {}),
      };

      const response = await fetch("/api/v1/settings/invitations", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: f.email.trim(),
          role: (f as { role?: string }).role || "EMPLOYEE",
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        const fieldErrors = result.details
          ? Object.values(result.details).flat().filter(Boolean).join(", ")
          : "";

        throw new Error(
          fieldErrors || result.error || "Unable to send invitation.",
        );
      }

      onClose();
      return;

      const person: Person = {
        id: result.id,
        workScheduleId: null,
        attendancePolicyId: null,
        name: `${result.firstName} ${result.lastName}`.trim(),
        jobTitle: result.jobTitle ?? "Not specified",
        branch:
          locations.find((item) => item.id === result.locationId)?.name ??
          "Not assigned",
        department:
          departments.find((item) => item.id === result.departmentId)?.name ??
          "Not assigned",
        phone: result.phone ?? "",
        email: result.email ?? "",
        joined: result.hireDate,
        status: ({
          ACTIVE: "Active",
          ON_LEAVE: "On leave",
          EXITED: "Exited",
        } as Record<string, Person["status"]>)[result.status] ?? "Active",
        manager: "Not assigned",
        salaryPKR: canSeePay ? result.monthlySalary ?? null : null,
        leaveLeft: null,
        attendance: null,
        rating: null,
        documents: [],
      };

      onSave(person);

      setF({
        name: "",
        email: "",
        jobTitle: "",
        locationId: "",
        departmentId: "",
        phone: "",
        salary: "",
      });
      setProgress(0);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Invite employee">
      <form className="space-y-4" onSubmit={handleSubmit}>
        <div className="grid gap-3">
          <Field label="Email address">
            <Input
              name="email"
              type="email"
              required
              placeholder="colleague@company.com"
              value={f.email}
              onChange={(e) => setF({ ...f, email: e.target.value })}
            />
          </Field>

          <Field label="Organization role">
            <Select
              name="role"
              value={(f as { role?: string }).role || "EMPLOYEE"}
              onChange={(e) =>
                setF({ ...f, role: e.target.value } as typeof f)
              }
            >
              <option value="EMPLOYEE">Employee</option>
              <option value="MANAGER">Manager</option>
              <option value="ADMIN">Admin</option>
            </Select>
          </Field>
        </div>

        {error && (
          <p className="text-sm text-red-300" role="alert">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2">
          <Button
            type="button"
            onClick={onClose}
            disabled={loading}
          >
            Cancel
          </Button>

          <Button
            variant="gold"
            type="submit"
            disabled={loading}
          >
            {loading ? "Sending..." : "Send invite"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}


function EditEmployee({
  open,
  onClose,
  onSave,
  person,
  people,
  locations,
  departments,
  canSeePay,
}: {
  open: boolean;
  onClose: () => void;
  onSave: (person: Person) => void;
  person: Person;
  people: Person[];
  locations: OrganizationOption[];
  departments: OrganizationOption[];
  canSeePay: boolean;
}) {
  const [f, setF] = useState({
    name: person.name,
    email: person.email ?? "",
    jobTitle: person.jobTitle === "Not specified" ? "" : person.jobTitle,
    phone: person.phone ?? "",
    locationId:
      locations.find((item) => item.name === person.branch)?.id ?? "",
    departmentId:
      departments.find((item) => item.name === person.department)?.id ?? "",
    managerId:
      people.find((item) => item.name === person.manager)?.id ?? "",
    salary:
      person.salaryPKR === null ? "" : String(person.salaryPKR),
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");

    const nameParts = f.name.trim().split(/\s+/);
    const firstName = nameParts[0];
    const lastName = nameParts.slice(1).join(" ");

    if (!firstName || !lastName) {
      setError("Please enter the employee's first and last name.");
      return;
    }

    if (
      f.salary &&
      (!Number.isSafeInteger(Number(f.salary)) ||
        Number(f.salary) < 0)
    ) {
      setError("Please enter a valid monthly salary.");
      return;
    }

    setLoading(true);

    try {
      const payload = {
        firstName,
        lastName,
        // The current API schema does not support setting email to null.
        // An empty email is therefore omitted to preserve the existing value.
        ...(f.email.trim()
          ? { email: f.email.trim() }
          : {}),
        phone: f.phone.trim(),
        jobTitle: f.jobTitle.trim(),
        locationId: f.locationId || null,
        departmentId: f.departmentId || null,
        ...(canSeePay
          ? {
            monthlySalary: f.salary
              ? Number(f.salary)
              : null,
          }
          : {}),
      };

      const response = await fetch(
        `/api/v1/employees/${encodeURIComponent(person.id)}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        },
      );

      const result = await response.json();

      if (!response.ok) {
        const fieldErrors = result.details
          ? Object.values(result.details)
            .flat()
            .filter(Boolean)
            .join(", ")
          : "";

        throw new Error(
          fieldErrors ||
          result.error ||
          "Unable to update employee.",
        );
      }

      const updatedPerson: Person = {
        ...person,
        id: result.id,
        name: `${result.firstName} ${result.lastName}`.trim(),
        jobTitle: result.jobTitle ?? "Not specified",
        branch:
          result.location?.name ??
          locations.find(
            (item) => item.id === result.locationId,
          )?.name ??
          "Not assigned",
        department:
          result.department?.name ??
          departments.find(
            (item) => item.id === result.departmentId,
          )?.name ??
          "Not assigned",
        manager:
          people.find((item) => item.id === f.managerId)?.name ??
          "Not assigned",
        phone: result.phone ?? "",
        email: result.email ?? person.email ?? "",
        joined: result.hireDate ?? person.joined,
        salaryPKR: canSeePay
          ? result.monthlySalary ?? null
          : person.salaryPKR,
      };

      onSave(updatedPerson);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Edit ${person.name}`}
      wide
    >
      <form
        className="space-y-4"
        onSubmit={handleSubmit}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Full name">
            <Input
              name="name"
              required
              placeholder="e.g. Ahmed Khan"
              value={f.name}
              onChange={(e) =>
                setF({ ...f, name: e.target.value })
              }
            />
          </Field>

          <Field label="Email address">
            <Input
              name="email"
              type="email"
              placeholder="employee@example.com"
              value={f.email}
              onChange={(e) =>
                setF({ ...f, email: e.target.value })
              }
            />
          </Field>

          <Field label="Job title">
            <Input
              name="jobTitle"
              placeholder="e.g. Software Engineer"
              value={f.jobTitle}
              onChange={(e) =>
                setF({ ...f, jobTitle: e.target.value })
              }
            />
          </Field>

          <Field label="Phone">
            <Input
              name="phone"
              inputMode="tel"
              placeholder="03xx-xxxxxxx"
              value={f.phone}
              onChange={(e) =>
                setF({ ...f, phone: e.target.value })
              }
            />
          </Field>

          <Field label="Branch">
            <Select
              value={f.locationId}
              onChange={(e) =>
                setF({ ...f, locationId: e.target.value })
              }
            >
              <option value="">Not assigned</option>
              {locations.map((location) => (
                <option
                  key={location.id}
                  value={location.id}
                >
                  {location.name}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Department">
            <Select
              value={f.departmentId}
              onChange={(e) =>
                setF({ ...f, departmentId: e.target.value })
              }
            >
              <option value="">Not assigned</option>
              {departments.map((department) => (
                <option
                  key={department.id}
                  value={department.id}
                >
                  {department.name}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Manager">
            <Select
              name="managerId"
              value={f.managerId}
              onChange={(e) =>
                setF({ ...f, managerId: e.target.value })
              }
            >
              <option value="">Not assigned</option>
              {people
                .filter((item) => item.id !== person.id)
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
            </Select>
          </Field>

          {canSeePay && (
            <Field
              label="Monthly salary (PKR)"
              hint="Visible to admins only"
            >
              <Input
                type="number"
                min={0}
                step={1}
                value={f.salary}
                onChange={(e) =>
                  setF({ ...f, salary: e.target.value })
                }
              />
            </Field>
          )}
        </div>

        {error && (
          <p className="rounded-lg border border-red-400/30 bg-red-500/10 p-3 text-sm text-red-300">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2">
          <Button
            type="button"
            onClick={onClose}
            disabled={loading}
          >
            Cancel
          </Button>

          <Button
            variant="gold"
            type="submit"
            disabled={loading}
          >
            {loading ? "Updating..." : "Update employee"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}


function JobDescriptionPanel({
  employeeId,
  employeeName,
  canManage,
  jobDescription,
  loading,
  error,
  onChange,
  toast,
}: {
  employeeId: string;
  employeeName: string;
  canManage: boolean;
  jobDescription: JobDescription | null;
  loading: boolean;
  error: string;
  onChange: (value: JobDescription | null) => void;
  toast: (message: string) => void;
}) {
  const emptyForm = {
    title: "",
    summary: "",
    responsibilities: "",
    qualifications: "",
    requiredSkills: "",
    experienceRequirements: "",
    performanceExpectations: "",
  };

  const askConfirm = useConfirm();
  const [form, setForm] = useState(emptyForm);
  const [editing, setEditing] = useState(false);
  const [applyingLeave, setApplyingLeave] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  useEffect(() => {
    if (!editing) {
      // Resets the form to the saved job description when not editing. Kept as-is so behaviour does not change.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setForm(
        jobDescription
          ? {
            title: jobDescription.title,
            summary: jobDescription.summary ?? "",
            responsibilities: jobDescription.responsibilities ?? "",
            qualifications: jobDescription.qualifications ?? "",
            requiredSkills: jobDescription.requiredSkills ?? "",
            experienceRequirements: jobDescription.experienceRequirements ?? "",
            performanceExpectations: jobDescription.performanceExpectations ?? "",
          }
          : emptyForm,
      );
    }
  }, [jobDescription, editing, employeeId]);

  function updateField(
    field: keyof typeof emptyForm,
    value: string,
  ) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function save() {
    setFormError("");

    if (!form.title.trim()) {
      setFormError("Please enter a job description title.");
      return;
    }

    setSaving(true);

    try {
      const response = await fetch(
        jobDescription
          ? `/api/v1/employees/${encodeURIComponent(employeeId)}/job-description/edit`
          : `/api/v1/employees/${encodeURIComponent(employeeId)}/job-description`,
        {
          method: jobDescription ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(form),
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to save job description.");
      }

      onChange(result);
      setEditing(false);
      toast(
        jobDescription
          ? "Job description updated. Publish it to make it visible to the employee."
          : "Job description created successfully.",
      );
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Unable to save job description.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function changeStatus(action: "PUBLISH" | "ARCHIVE") {
    if (!jobDescription) return;

    const confirmation =
      action === "ARCHIVE"
        ? "Are you sure you want to archive this job description?"
        : "Publish this job description so the employee can view it?";

    if (!(await askConfirm({ title: action === "ARCHIVE" ? "Archive job description?" : "Publish job description?", message: confirmation, confirmLabel: action === "ARCHIVE" ? "Archive" : "Publish", danger: action === "ARCHIVE" }))) return;

    setSaving(true);
    setFormError("");

    try {
      const response = await fetch(
        `/api/v1/employees/${encodeURIComponent(employeeId)}/job-description/status`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action }),
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to update job description status.");
      }

      onChange(result);
      toast(
        action === "PUBLISH"
          ? "Job description published successfully."
          : "Job description archived successfully.",
      );
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Unable to update status.",
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <p className="text-sm text-white/65">Loading job description...</p>;
  }

  if (error) {
    return <p className="text-sm text-red-300">{error}</p>;
  }

  if (!jobDescription && !canManage) {
    return <Empty text="No published job description is available." />;
  }

  const statusLabel = jobDescription?.status ?? "NOT CREATED";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="font-semibold">Job description</h4>
          <p className="text-xs text-white/65">{employeeName}</p>
        </div>

        {jobDescription && (
          <Badge
            tone={
              jobDescription.status === "PUBLISHED"
                ? "green"
                : jobDescription.status === "DRAFT"
                  ? "gold"
                  : "red"
            }
          >
            {statusLabel}
          </Badge>
        )}
      </div>

      {editing ? (
        <div className="space-y-3">
          <Field label="Job title">
            <Input
              value={form.title}
              onChange={(e) => updateField("title", e.target.value)}
              placeholder="e.g. Branch Manager"
              maxLength={160}
            />
          </Field>

          <Field label="Summary">
            <Textarea
              value={form.summary}
              onChange={(e) => updateField("summary", e.target.value)}
              placeholder="Brief role overview..."
            />
          </Field>

          <Field label="Responsibilities">
            <Textarea
              value={form.responsibilities}
              onChange={(e) => updateField("responsibilities", e.target.value)}
              placeholder="Main duties and responsibilities..."
            />
          </Field>

          <Field label="Qualifications">
            <Textarea
              value={form.qualifications}
              onChange={(e) => updateField("qualifications", e.target.value)}
              placeholder="Education and qualifications..."
            />
          </Field>

          <Field label="Required skills">
            <Textarea
              value={form.requiredSkills}
              onChange={(e) => updateField("requiredSkills", e.target.value)}
              placeholder="Skills required for this role..."
            />
          </Field>

          <Field label="Experience requirements">
            <Textarea
              value={form.experienceRequirements}
              onChange={(e) => updateField("experienceRequirements", e.target.value)}
              placeholder="Required experience..."
            />
          </Field>

          <Field label="Performance expectations">
            <Textarea
              value={form.performanceExpectations}
              onChange={(e) => updateField("performanceExpectations", e.target.value)}
              placeholder="Expected outcomes and performance standards..."
            />
          </Field>

          {formError && (
            <p className="text-sm text-red-300">{formError}</p>
          )}

          <div className="flex flex-wrap gap-2">
            <Button disabled={saving} onClick={save}>
              {saving ? "Saving..." : "Save job description"}
            </Button>
            <Button
              variant="glass"
              disabled={saving}
              onClick={() => setEditing(false)}
            >
              Cancel
            </Button>
          </div>
        </div>
      ) : jobDescription ? (
        <div className="space-y-3 text-sm">
          {[
            ["Summary", jobDescription.summary],
            ["Responsibilities", jobDescription.responsibilities],
            ["Qualifications", jobDescription.qualifications],
            ["Required skills", jobDescription.requiredSkills],
            ["Experience requirements", jobDescription.experienceRequirements],
            ["Performance expectations", jobDescription.performanceExpectations],
          ].map(([label, value]) =>
            value ? (
              <div key={label} className="glass-inset rounded-xl p-3">
                <p className="mb-1 text-xs font-medium text-white/65">{label}</p>
                <p className="whitespace-pre-wrap text-white/90">{value}</p>
              </div>
            ) : null,
          )}

          {jobDescription.status === "PUBLISHED" && jobDescription.publishedAt && (
            <p className="text-xs text-white/60">
              Published {new Date(jobDescription.publishedAt).toLocaleDateString()}
            </p>
          )}

          {canManage && jobDescription.status !== "ARCHIVED" && (
            <div className="flex flex-wrap gap-2">
              <Button
                disabled={saving}
                onClick={() => setEditing(true)}
              >
                Edit
              </Button>

              {jobDescription.status === "DRAFT" && (
                <Button
                  variant="gold"
                  disabled={saving}
                  onClick={() => changeStatus("PUBLISH")}
                >
                  Publish
                </Button>
              )}

              <Button
                variant="glass"
                disabled={saving}
                onClick={() => changeStatus("ARCHIVE")}
              >
                Archive
              </Button>
            </div>
          )}

          {jobDescription.status === "ARCHIVED" && (
            <p className="text-xs text-white/65">
              This job description is archived and read-only.
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <Empty text="No job description has been created for this employee." />
          <Button onClick={() => setEditing(true)}>
            Create job description
          </Button>
        </div>
      )}

      {formError && !editing && (
        <p className="text-sm text-red-300">{formError}</p>
      )}
    </div>
  );
}

function ApplyLeaveModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (req: LeaveRequest) => void;
}) {
  const [kind, setKind] = useState<"ANNUAL" | "SICK" | "CASUAL" | "UNPAID">("ANNUAL");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/v1/leaves", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, startDate, endDate, reason }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error ?? "Unable to submit leave request");
      const empName = data.employee
        ? `${data.employee.firstName} ${data.employee.lastName}`.trim()
        : "You";
      const kindLabel = kind.charAt(0) + kind.slice(1).toLowerCase();
      onCreated({
        id: data.id,
        employee: empName,
        type: kindLabel as LeaveRequest["type"],
        from: startDate,
        to: endDate,
        days: data.days ?? 1,
        reason,
        status: "Pending",
      });
      setStartDate("");
      setEndDate("");
      setReason("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Apply for leave">
      <form className="space-y-4" onSubmit={handleSubmit}>
        <Field label="Leave type">
          <Select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
            <option value="ANNUAL">Annual</option>
            <option value="SICK">Sick</option>
            <option value="CASUAL">Casual</option>
            <option value="UNPAID">Unpaid</option>
          </Select>
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Start date">
            <Input type="date" required value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </Field>
          <Field label="End date">
            <Input type="date" required value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          </Field>
        </div>
        <Field label="Reason">
          <Input
            required
            placeholder="Brief reason for leave"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </Field>
        {error && <p className="text-sm text-red-300">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="gold" disabled={loading}>
            {loading ? "Submitting..." : "Submit request"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
