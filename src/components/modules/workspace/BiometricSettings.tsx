
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { isRecoverableIgnoredPunch } from "@/modules/integrations/biometric/eligibility";
import { useConfirm } from "@/components/ui/kit";

type DeviceStatus = "ACTIVE" | "INACTIVE";
type AgentStatus = "ACTIVE" | "REVOKED";
type ConnectionType = "ADMS" | "CLOUD" | "LOCAL_AGENT";

type Device = {
    id: string;
    name: string;
    vendor: string;
    deviceModel: string | null;
    serialNumber: string | null;
    connectionType: ConnectionType;
    status: DeviceStatus;
    locationId: string | null;
    agentId: string | null;
    ipAddress: string | null;
    port: number | null;
    lastSeenAt: string | null;
    location: { id: string; name: string } | null;
    agent: {
        id: string;
        name: string;
        status: AgentStatus;
        lastSeenAt: string | null;
    } | null;
    _count: { mappings: number; punches: number };
};

type Agent = {
    id: string;
    name: string;
    version: string | null;
    status: AgentStatus;
    lastSeenAt: string | null;
    createdAt: string;
    _count: { devices: number; punches: number };
};

type Employee = {
    id: string;
    firstName: string;
    lastName: string;
    jobTitle: string | null;
    status: string;
};

type Branch = {
    id: string;
    name: string;
};

type Mapping = {
    id: string;
    pin: string;
    employeeId: string;
    employee: {
        firstName: string;
        lastName: string;
        jobTitle: string | null;
        status?: string;
    };
};

type Punch = {
    id: string;
    pin: string;
    occurredAt: string;
    receivedAt: string;
    punchType: string | null;
    status: "PENDING" | "PROCESSED" | "IGNORED" | "FAILED";
    errorMessage: string | null;
    processedAt: string | null;
    attendanceId: string | null;
    agent: { name: string } | null;
    device: { name: string };
    employee: {
        firstName: string;
        lastName: string;
        jobTitle: string | null;
    } | null;
};

type UnmappedPin = {
    pin: string;
    pendingCount: number;
    firstPunchAt: string;
    lastPunchAt: string;
};

const inputClass =
    "w-full rounded-xl border border-navy-700/25 bg-silk px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-400/50";

const buttonClass =
    "rounded-xl border border-white/10 bg-white/10 px-3 py-2 text-sm text-white transition hover:bg-white/15 disabled:cursor-not-allowed disabled:opacity-50";

const primaryButtonClass =
    "rounded-xl border border-cyan-400/30 bg-cyan-400/15 px-4 py-2.5 text-sm font-medium text-cyan-100 transition hover:bg-cyan-400/25 disabled:opacity-50";

function dateLabel(value: string | null) {
    if (!value) return "Never";
    return new Date(value).toLocaleString();
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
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

export function BiometricSettings({
    canManage,
}: {
    canManage: boolean;
}) {
    const askConfirm = useConfirm();
    const [devices, setDevices] = useState<Device[]>([]);
    const [agents, setAgents] = useState<Agent[]>([]);
    const [branches, setBranches] = useState<Branch[]>([]);
    const [employees, setEmployees] = useState<Employee[]>([]);
    const [mappings, setMappings] = useState<Mapping[]>([]);

    const [punches, setPunches] = useState<Punch[]>([]);
    const [unmappedPins, setUnmappedPins] = useState<UnmappedPin[]>([]);
    const [punchesLoading, setPunchesLoading] = useState(false);
    const [punchesPage, setPunchesPage] = useState(1);
    const [punchesTotalPages, setPunchesTotalPages] = useState(1);

    const [selectedDeviceId, setSelectedDeviceId] = useState("");
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    const [showDeviceForm, setShowDeviceForm] = useState(false);
    const [showAgentForm, setShowAgentForm] = useState(false);

    const [deviceForm, setDeviceForm] = useState({
        name: "",
        vendor: "ZKTECO",
        deviceModel: "",
        serialNumber: "",
        connectionType: "LOCAL_AGENT" as ConnectionType,
        locationId: "",
        agentId: "",
        ipAddress: "",
        port: "4370",
    });

    const [agentForm, setAgentForm] = useState({
        name: "",
        version: "",
    });

    const [mappingForm, setMappingForm] = useState({
        pin: "",
        employeeId: "",
    });

    const [newToken, setNewToken] = useState("");
    const [newAgentName, setNewAgentName] = useState("");

    const loadData = useCallback(async () => {
        if (!canManage) {
            setLoading(false);
            return;
        }

        setError("");

        try {
            const [deviceData, agentData, branchData, employeeData] =
                await Promise.all([
                    request<Device[]>("/api/v1/integrations/biometric/devices"),
                    request<Agent[]>("/api/v1/integrations/biometric/agents"),
                    request<Branch[]>("/api/v1/settings/branches"),
                    request<Employee[]>("/api/v1/employees"),
                ]);

            setDevices(deviceData);
            setAgents(agentData);
            setBranches(branchData);
            setEmployees(
                employeeData.filter((employee) => employee.status === "ACTIVE"),
            );

            setSelectedDeviceId((current) => {
                if (current && deviceData.some((device) => device.id === current)) {
                    return current;
                }
                return deviceData[0]?.id ?? "";
            });
        } catch (err) {
            setError(err instanceof Error ? err.message : "Unable to load biometric settings");
        } finally {
            setLoading(false);
        }
    }, [canManage]);

    const loadMappings = useCallback(async () => {
        if (!selectedDeviceId || !canManage) {
            setMappings([]);
            return;
        }

        try {
            const data = await request<Mapping[]>(
                `/api/v1/integrations/biometric/devices/${selectedDeviceId}/mappings`,
            );
            setMappings(data);
        } catch (err) {
            setError(err instanceof Error ? err.message : "Unable to load PIN mappings");
        }
    }, [selectedDeviceId, canManage]);


    const loadPunches = useCallback(async () => {
        if (!selectedDeviceId || !canManage) {
            setPunches([]);
            return;
        }

        setPunchesLoading(true);

        try {
            const data = await request<{
                items: Punch[];
                pagination: {
                    page: number;
                    totalPages: number;
                };
                unmappedPins: UnmappedPin[];
            }>(
                `/api/v1/integrations/biometric/devices/${selectedDeviceId}/punches?page=${punchesPage}&pageSize=10`,
            );

            setPunches(data.items);
            setPunchesTotalPages(data.pagination.totalPages);
            setUnmappedPins(data.unmappedPins);
        } catch (err) {
            setError(err instanceof Error ? err.message : "Failed to load punch history");
        } finally {
            setPunchesLoading(false);
        }
    }, [selectedDeviceId, canManage, punchesPage]);

    useEffect(() => {
        // Loads data when its inputs change; the loader sets its own loading state. Kept as-is so behaviour does not change.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        void loadData();
    }, [loadData]);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        void loadMappings();
    }, [loadMappings]);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        void loadPunches();
    }, [loadPunches]);

    async function runAction(action: () => Promise<void>, message: string) {
        setSaving(true);
        setError("");
        setSuccess("");

        try {
            await action();
            setSuccess(message);
            await loadData();
            await loadMappings();
            await loadPunches();
        } catch (err) {
            setError(err instanceof Error ? err.message : "The operation failed");
        } finally {
            setSaving(false);
        }
    }

    async function createDevice(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();

        await runAction(async () => {
            await request("/api/v1/integrations/biometric/devices", {
                method: "POST",
                body: JSON.stringify({
                    name: deviceForm.name,
                    vendor: deviceForm.vendor,
                    deviceModel: deviceForm.deviceModel || null,
                    serialNumber: deviceForm.serialNumber || null,
                    connectionType: deviceForm.connectionType,
                    locationId: deviceForm.locationId || null,
                    agentId:
                        deviceForm.connectionType === "LOCAL_AGENT"
                            ? deviceForm.agentId || null
                            : null,
                    ipAddress: deviceForm.ipAddress || null,
                    port: deviceForm.port ? Number(deviceForm.port) : null,
                }),
            });

            setDeviceForm({
                name: "",
                vendor: "ZKTECO",
                deviceModel: "",
                serialNumber: "",
                connectionType: "LOCAL_AGENT",
                locationId: "",
                agentId: "",
                ipAddress: "",
                port: "4370",
            });

            setShowDeviceForm(false);
        }, "Device created successfully");
    }

    async function createAgent(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();

        await runAction(async () => {
            const result = await request<{
                agent: Agent;
                token: string;
            }>("/api/v1/integrations/biometric/agents", {
                method: "POST",
                body: JSON.stringify({
                    name: agentForm.name,
                    version: agentForm.version || undefined,
                }),
            });

            setNewToken(result.token);
            setNewAgentName(result.agent.name);
            setAgentForm({ name: "", version: "" });
            setShowAgentForm(false);
        }, "Agent created successfully. Copy its token now.");
    }

    function selectUnmappedPin(pin: string) {
        setMappingForm((current) => ({
            ...current,
            pin,
        }));
    }

    async function createMapping(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();


        if (!selectedDeviceId) return;

        await runAction(async () => {
            await request(
                `/api/v1/integrations/biometric/devices/${selectedDeviceId}/mappings`,
                {
                    method: "POST",
                    body: JSON.stringify(mappingForm),
                },
            );

            setMappingForm({ pin: "", employeeId: "" });
        }, "Employee PIN mapping created");
    }

    async function toggleDevice(device: Device) {
        await runAction(async () => {
            await request(`/api/v1/integrations/biometric/devices/${device.id}`, {
                method: "PATCH",
                body: JSON.stringify({
                    status: device.status === "ACTIVE" ? "INACTIVE" : "ACTIVE",
                }),
            });
        }, "Device status updated");
    }


    async function assignDeviceAgent(device: Device, agentId: string) {
        await runAction(async () => {
            await request(`/api/v1/integrations/biometric/devices/${device.id}`, {
                method: "PATCH",
                body: JSON.stringify({
                    agentId: agentId || null,
                }),
            });
        }, "Device agent assignment updated");
    }


    async function revokeAgent(agent: Agent) {
        if (!(await askConfirm({ title: "Revoke agent?", message: `Revoke agent "${agent.name}"? Its token will stop working.`, confirmLabel: "Revoke" }))) {
            return;
        }

        await runAction(async () => {
            await request(`/api/v1/integrations/biometric/agents/${agent.id}`, {
                method: "DELETE",
            });
        }, "Agent revoked");
    }

    async function deleteMapping(mapping: Mapping) {
        if (!selectedDeviceId) return;

        if (!(await askConfirm({ title: "Remove mapping?", message: `Remove PIN ${mapping.pin} mapping?`, confirmLabel: "Remove" }))) return;

        await runAction(async () => {
            await request(
                `/api/v1/integrations/biometric/devices/${selectedDeviceId}/mappings/${mapping.id}`,
                { method: "DELETE" },
            );
        }, "PIN mapping removed");
    }

    const [reprocessingPunch, setReprocessingPunch] = useState<Punch | null>(null);
    const [reprocessing, setReprocessing] = useState(false);
    const [processingPunchId, setProcessingPunchId] = useState<string | null>(null);
    const [processingAllPending, setProcessingAllPending] = useState(false);
    const [ignoringPunch, setIgnoringPunch] = useState<Punch | null>(null);
    const [ignoreReason, setIgnoreReason] = useState("");
    const [ignoring, setIgnoring] = useState(false);

    const processPendingPunch = async (punch: Punch) => {
        if (!selectedDeviceId || processingPunchId || processingAllPending) return;
        setProcessingPunchId(punch.id);
        setError("");
        setSuccess("");
        try {
            const result = await request<{ outcome?: string; punch?: { status: string; errorMessage: string | null } }>(
                `/api/v1/integrations/biometric/devices/${selectedDeviceId}/punches/${punch.id}/process`,
                { method: "POST" },
            );
            const outcome = result.outcome ?? result.punch?.status ?? "processed";
            if (outcome === "unmapped") {
                setError(`PIN ${punch.pin} is not mapped to an employee. Map the PIN first, then process again.`);
            } else if (outcome === "ignored") {
                setError(result.punch?.errorMessage ?? "Punch was ignored by the attendance processor.");
            } else {
                setSuccess(`Punch processed (${outcome.replace(/_/g, " ")}).`);
            }
            await loadPunches();
        } catch (err) {
            setError(err instanceof Error ? err.message : "Failed to process pending punch.");
        } finally {
            setProcessingPunchId(null);
        }
    };

    const processAllPending = async () => {
        if (!selectedDeviceId || processingAllPending || processingPunchId) return;
        setProcessingAllPending(true);
        setError("");
        setSuccess("");
        try {
            const res = await request<{
                checked: number;
                clockedIn: number;
                clockedOut: number;
                ignored: number;
                unmapped: number;
                failed: number;
                remaining: number;
            }>(
                `/api/v1/integrations/biometric/devices/${selectedDeviceId}/punches/process-pending`,
                { method: "POST" },
            );
            setSuccess(
                `Checked ${res.checked} pending: ${res.clockedIn} in, ${res.clockedOut} out, ${res.unmapped} unmapped, ${res.ignored} ignored, ${res.failed} failed${res.remaining ? `, ${res.remaining} remaining` : ""}.`,
            );
            await loadPunches();
        } catch (err) {
            setError(err instanceof Error ? err.message : "Failed to process pending punches.");
        } finally {
            setProcessingAllPending(false);
        }
    };

    const confirmIgnorePunch = async () => {
        if (!selectedDeviceId || !ignoringPunch || ignoring) return;
        const reason = ignoreReason.trim();
        if (reason.length < 3) {
            setError("Please provide a reason (at least 3 characters) to ignore this punch.");
            return;
        }
        setIgnoring(true);
        setError("");
        setSuccess("");
        try {
            await request(
                `/api/v1/integrations/biometric/devices/${selectedDeviceId}/punches/${ignoringPunch.id}/ignore`,
                {
                    method: "POST",
                    body: JSON.stringify({ reason }),
                },
            );
            setIgnoringPunch(null);
            setIgnoreReason("");
            try {
                await loadPunches();
                setSuccess("Biometric punch marked as IGNORED and logged in audit history.");
            } catch {
                setSuccess("Biometric punch ignored, but failed to refresh history. Please reload.");
            }
        } catch (err) {
            setError(err instanceof Error ? err.message : "Failed to ignore biometric punch.");
        } finally {
            setIgnoring(false);
        }
    };

    const reprocessTriggerRef = useRef<HTMLButtonElement | null>(null);
    const reprocessDialogRef = useRef<HTMLDivElement | null>(null);
    const reprocessCancelRef = useRef<HTMLButtonElement | null>(null);

    useEffect(() => {
        if (!reprocessingPunch) return;
        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape" && !reprocessing) {
                setReprocessingPunch(null);
            }
        };
        window.addEventListener("keydown", onKeyDown);
        return () => {
            document.body.style.overflow = prevOverflow;
            window.removeEventListener("keydown", onKeyDown);
        };
    }, [reprocessingPunch, reprocessing]);

    useEffect(() => {
        if (!reprocessingPunch) return;

        // Move keyboard focus into the dialog.
        reprocessCancelRef.current?.focus();

        const handleTab = (event: KeyboardEvent) => {
            if (event.key !== "Tab") return;

            const dialog = reprocessDialogRef.current;
            if (!dialog) return;

            const focusableElements = Array.from(
                dialog.querySelectorAll<HTMLElement>(
                    'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
                ),
            ).filter((element) => !element.hasAttribute("hidden"));

            if (focusableElements.length === 0) {
                event.preventDefault();
                dialog.focus();
                return;
            }

            const first = focusableElements[0];
            const last = focusableElements[focusableElements.length - 1];

            if (
                event.shiftKey &&
                (document.activeElement === first ||
                    !dialog.contains(document.activeElement))
            ) {
                event.preventDefault();
                last.focus();
            } else if (
                !event.shiftKey &&
                (document.activeElement === last ||
                    !dialog.contains(document.activeElement))
            ) {
                event.preventDefault();
                first.focus();
            }
        };

        document.addEventListener("keydown", handleTab);

        return () => {
            document.removeEventListener("keydown", handleTab);

            // Return focus to the button that opened the dialog.
            if (reprocessTriggerRef.current?.isConnected) {
                reprocessTriggerRef.current.focus();
            }
        };
    }, [reprocessingPunch]);

    const confirmReprocessPunch = async () => {
        if (!reprocessingPunch || reprocessing) return;
        setReprocessing(true);
        setError("");
        setSuccess("");
        try {
            await request(`/api/v1/integrations/biometric/punches/${reprocessingPunch.id}/reprocess`, {
                method: "POST",
            });
            setReprocessingPunch(null);

            try {
                await Promise.all([loadData(), loadPunches()]);
                setSuccess("Ignored biometric punch reprocessed and attendance recorded.");
            } catch {
                setSuccess(
                    "Punch reprocessed, but the page could not refresh all biometric data. Please reload.",
                );
            }
        } catch (err) {
            setError(err instanceof Error ? err.message : "Failed to reprocess biometric punch.");
        } finally {
            setReprocessing(false);
        }
    };

    async function retryPunch(punch: Punch) {
        if (!selectedDeviceId) return;

        await runAction(async () => {
            await request(
                `/api/v1/integrations/biometric/devices/${selectedDeviceId}/punches/${punch.id}/retry`,
                { method: "POST" },
            );
        }, `Punch ${punch.pin} retry completed`);
    }

    async function copyToken() {
        try {
            await navigator.clipboard.writeText(newToken);
            setSuccess("Agent token copied to clipboard");
        } catch {
            setError("Unable to copy token. Select and copy it manually.");
        }
    }


    async function copyDeviceId(deviceId: string) {
        try {
            await navigator.clipboard.writeText(deviceId);
            setSuccess("Device ID copied to clipboard");
            setError("");
        } catch {
            setError("Unable to copy device ID. Please select and copy it manually.");
        }
    }


    if (!canManage) {
        return (
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-5 text-sm text-white/70">
                Only company owners and admins can manage biometric integrations.
            </div>
        );
    }

    if (loading) {
        return <p className="text-sm text-white/65">Loading biometric settings...</p>;
    }

    const selectedDevice = devices.find(
        (device) => device.id === selectedDeviceId,
    );

    return (
        <div className="space-y-5">
            <div>
                <h3 className="text-lg font-semibold text-white">Biometric integration</h3>
                <p className="mt-1 text-sm text-white/65">
                    Manage attendance devices, local agents and employee PIN mappings.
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

            {newToken && (
                <section className="space-y-3 rounded-xl border border-amber-400/30 bg-amber-400/10 p-4">
                    <div>
                        <h4 className="font-semibold text-amber-100">
                            Copy your new agent token
                        </h4>
                        <p className="mt-1 text-sm text-amber-100/70">
                            This token is shown only once. Save it securely in the agent configuration.
                        </p>
                    </div>

                    <textarea
                        readOnly
                        value={newToken}
                        rows={3}
                        className={inputClass}
                    />

                    <div className="flex flex-wrap gap-2">
                        <button type="button" className={primaryButtonClass} onClick={copyToken}>
                            Copy token
                        </button>
                        <button
                            type="button"
                            className={buttonClass}
                            onClick={() => setNewToken("")}
                        >
                            I&apos;ve saved it
                        </button>
                    </div>
                </section>
            )}

            <section className="space-y-3 rounded-xl border border-white/10 bg-white/[0.025] p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h4 className="font-semibold text-white">Attendance devices</h4>
                        <p className="text-xs text-white/65">
                            {devices.length} configured device(s)
                        </p>
                    </div>
                    <button
                        type="button"
                        className={primaryButtonClass}
                        onClick={() => setShowDeviceForm((value) => !value)}
                    >
                        {showDeviceForm ? "Cancel" : "+ Add device"}
                    </button>
                </div>

                {showDeviceForm && (
                    <form onSubmit={createDevice} className="grid gap-3 rounded-xl border border-white/10 p-4 md:grid-cols-2">
                        <label className="space-y-1 text-xs text-white/70">
                            Device name *
                            <input
                                required
                                className={inputClass}
                                value={deviceForm.name}
                                onChange={(e) => setDeviceForm({ ...deviceForm, name: e.target.value })}
                                placeholder="Head Office K40"
                            />
                        </label>

                        <label className="space-y-1 text-xs text-white/70">
                            Vendor
                            <input
                                className={inputClass}
                                value={deviceForm.vendor}
                                onChange={(e) => setDeviceForm({ ...deviceForm, vendor: e.target.value })}
                            />
                        </label>

                        <label className="space-y-1 text-xs text-white/70">
                            Model
                            <input
                                className={inputClass}
                                value={deviceForm.deviceModel}
                                onChange={(e) => setDeviceForm({ ...deviceForm, deviceModel: e.target.value })}
                                placeholder="K40"
                            />
                        </label>

                        <label className="space-y-1 text-xs text-white/70">
                            Serial number
                            <input
                                className={inputClass}
                                value={deviceForm.serialNumber}
                                onChange={(e) => setDeviceForm({ ...deviceForm, serialNumber: e.target.value })}
                            />
                        </label>

                        <label className="space-y-1 text-xs text-white/70">
                            Connection type *
                            <select
                                className={inputClass}
                                value={deviceForm.connectionType}
                                onChange={(e) =>
                                    setDeviceForm({
                                        ...deviceForm,
                                        connectionType: e.target.value as ConnectionType,
                                        agentId: "",
                                    })
                                }
                            >
                                <option value="LOCAL_AGENT">Local agent</option>
                                <option value="ADMS">ADMS / Push</option>
                                <option value="CLOUD">Vendor cloud</option>
                            </select>
                        </label>

                        <label className="space-y-1 text-xs text-white/70">
                            Branch
                            <select
                                className={inputClass}
                                value={deviceForm.locationId}
                                onChange={(e) => setDeviceForm({ ...deviceForm, locationId: e.target.value })}
                            >
                                <option value="">No branch assigned</option>
                                {branches.map((branch) => (
                                    <option key={branch.id} value={branch.id}>{branch.name}</option>
                                ))}
                            </select>
                        </label>

                        {deviceForm.connectionType === "LOCAL_AGENT" && (
                            <label className="space-y-1 text-xs text-white/70">
                                Agent
                                <select
                                    className={inputClass}
                                    value={deviceForm.agentId}
                                    onChange={(e) => setDeviceForm({ ...deviceForm, agentId: e.target.value })}
                                >
                                    <option value="">Select an agent</option>
                                    {agents.filter((agent) => agent.status === "ACTIVE").map((agent) => (
                                        <option key={agent.id} value={agent.id}>{agent.name}</option>
                                    ))}
                                </select>
                            </label>
                        )}

                        <label className="space-y-1 text-xs text-white/70">
                            Device IP address
                            <input
                                className={inputClass}
                                value={deviceForm.ipAddress}
                                onChange={(e) => setDeviceForm({ ...deviceForm, ipAddress: e.target.value })}
                                placeholder="192.168.1.201"
                            />
                        </label>

                        <label className="space-y-1 text-xs text-white/70">
                            Port
                            <input
                                type="number"
                                min="1"
                                max="65535"
                                className={inputClass}
                                value={deviceForm.port}
                                onChange={(e) => setDeviceForm({ ...deviceForm, port: e.target.value })}
                            />
                        </label>

                        <div className="flex items-center gap-2 md:col-span-2">
                            <button disabled={saving} className={primaryButtonClass}>
                                {saving ? "Saving..." : "Create device"}
                            </button>
                            <button
                                type="button"
                                className={buttonClass}
                                onClick={() => setShowDeviceForm(false)}
                            >
                                Cancel
                            </button>
                        </div>
                    </form>
                )}

                {devices.length === 0 ? (
                    <p className="rounded-xl bg-white/[0.03] p-4 text-sm text-white/65">
                        No biometric devices configured yet.
                    </p>
                ) : (
                    <div className="space-y-2">
                        {devices.map((device) => (
                            <div key={device.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 p-3">
                                <div className="min-w-0">
                                    <p className="font-medium text-white">{device.name}</p>

                                    <div className="mt-2 flex flex-wrap items-center gap-2">
                                        <code className="rounded-md bg-white/5 px-2 py-1 text-xs text-cyan-200">
                                            {device.id}
                                        </code>
                                        <button
                                            type="button"
                                            className={buttonClass}
                                            disabled={saving}
                                            onClick={() => void copyDeviceId(device.id)}
                                        >
                                            Copy ID
                                        </button>
                                    </div>

                                    <p className="mt-1 text-xs text-white/65">
                                        {device.vendor} {device.deviceModel ?? ""}
                                        {" · "}{device.connectionType.replace("_", " ")}
                                        {device.location ? ` · ${device.location.name}` : ""}
                                    </p>
                                    <p className="mt-1 text-xs text-white/60">
                                        {device.agent?.name ?? "No agent"}
                                        {" · "}{device._count.mappings} mapping(s)
                                        {" · "}{device._count.punches} punch(es)
                                    </p>
                                    <p className="mt-1 text-xs text-white/60">
                                        Last seen: {dateLabel(device.lastSeenAt)}
                                    </p>
                                </div>


                                <div className="flex flex-wrap items-center gap-2">
                                    {device.connectionType === "LOCAL_AGENT" && (
                                        <select
                                            className={inputClass}
                                            value={device.agentId ?? ""}
                                            disabled={saving}
                                            onChange={(e) =>
                                                void assignDeviceAgent(device, e.target.value)
                                            }
                                        >
                                            <option value="">No agent assigned</option>
                                            {agents
                                                .filter((agent) => agent.status === "ACTIVE")
                                                .map((agent) => (
                                                    <option key={agent.id} value={agent.id}>
                                                        {agent.name}
                                                    </option>
                                                ))}
                                        </select>
                                    )}

                                    <span className={`rounded-full px-2 py-1 text-xs ${device.status === "ACTIVE" ? "bg-emerald-400/10 text-emerald-200" : "bg-white/10 text-white/65"}`}>
                                        {device.status}
                                    </span>

                                    <button
                                        type="button"
                                        disabled={saving}
                                        className={buttonClass}
                                        onClick={() => void toggleDevice(device)}
                                    >
                                        {device.status === "ACTIVE" ? "Deactivate" : "Activate"}
                                    </button>
                                </div>

                            </div>
                        ))}
                    </div>
                )}
            </section>

            <section className="space-y-3 rounded-xl border border-white/10 bg-white/[0.025] p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h4 className="font-semibold text-white">Local agents</h4>
                        <p className="text-xs text-white/65">
                            {agents.length} registered agent(s)
                        </p>
                    </div>
                    <button
                        type="button"
                        className={primaryButtonClass}
                        onClick={() => setShowAgentForm((value) => !value)}
                    >
                        {showAgentForm ? "Cancel" : "+ Create agent"}
                    </button>
                </div>

                {showAgentForm && (
                    <form onSubmit={createAgent} className="grid gap-3 rounded-xl border border-white/10 p-4 md:grid-cols-2">
                        <label className="space-y-1 text-xs text-white/70">
                            Agent name *
                            <input
                                required
                                className={inputClass}
                                value={agentForm.name}
                                onChange={(e) => setAgentForm({ ...agentForm, name: e.target.value })}
                                placeholder="Head Office Attendance Agent"
                            />
                        </label>

                        <label className="space-y-1 text-xs text-white/70">
                            Agent version
                            <input
                                className={inputClass}
                                value={agentForm.version}
                                onChange={(e) => setAgentForm({ ...agentForm, version: e.target.value })}
                                placeholder="0.1.0"
                            />
                        </label>

                        <button disabled={saving} className={`${primaryButtonClass} md:col-span-2`}>
                            {saving ? "Creating..." : "Create agent"}
                        </button>
                    </form>
                )}

                {agents.length === 0 ? (
                    <p className="rounded-xl bg-white/[0.03] p-4 text-sm text-white/65">
                        No agents registered yet.
                    </p>
                ) : (
                    <div className="space-y-2">
                        {agents.map((agent) => (
                            <div key={agent.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 p-3">
                                <div>
                                    <p className="font-medium text-white">{agent.name}</p>
                                    <p className="mt-1 text-xs text-white/65">
                                        Version {agent.version ?? "Unknown"}
                                        {" · "}{agent._count.devices} device(s)
                                        {" · "}{agent._count.punches} punch(es)
                                    </p>
                                    <p className="mt-1 text-xs text-white/60">
                                        Last seen: {dateLabel(agent.lastSeenAt)}
                                    </p>
                                </div>

                                <div className="flex items-center gap-2">
                                    <span className={`rounded-full px-2 py-1 text-xs ${agent.status === "ACTIVE" ? "bg-emerald-400/10 text-emerald-200" : "bg-red-400/10 text-red-200"}`}>
                                        {agent.status}
                                    </span>
                                    {agent.status === "ACTIVE" && (
                                        <button
                                            type="button"
                                            disabled={saving}
                                            className={buttonClass}
                                            onClick={() => void revokeAgent(agent)}
                                        >
                                            Revoke
                                        </button>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </section>

            <section className="space-y-3 rounded-xl border border-white/10 bg-white/[0.025] p-4">
                <div>
                    <h4 className="font-semibold text-white">Employee PIN mappings</h4>
                    <p className="mt-1 text-xs text-white/65">
                        Match the PIN enrolled on a physical device to an Opsora employee.
                    </p>
                </div>

                <label className="block space-y-1 text-xs text-white/70">
                    Select device
                    <select
                        className={inputClass}
                        value={selectedDeviceId}
                        onChange={(e) => setSelectedDeviceId(e.target.value)}
                    >
                        {devices.length === 0 && <option value="">No devices available</option>}
                        {devices.map((device) => (
                            <option key={device.id} value={device.id}>{device.name}</option>
                        ))}
                    </select>
                </label>

                {selectedDevice && (
                    <>
                        <form id="biometric-mapping-form" onSubmit={createMapping} className="grid gap-3 rounded-xl border border-white/10 p-4 md:grid-cols-2">
                            <label className="space-y-1 text-xs text-white/70">
                                Device PIN *
                                <input
                                    required
                                    className={inputClass}
                                    value={mappingForm.pin}
                                    onChange={(e) => setMappingForm({ ...mappingForm, pin: e.target.value })}
                                    placeholder="e.g. 5"
                                />
                            </label>

                            <label className="space-y-1 text-xs text-white/70">
                                Employee *
                                <select
                                    required
                                    className={inputClass}
                                    value={mappingForm.employeeId}
                                    onChange={(e) => setMappingForm({ ...mappingForm, employeeId: e.target.value })}
                                >
                                    <option value="">Select employee</option>
                                    {employees.map((employee) => (
                                        <option key={employee.id} value={employee.id}>
                                            {employee.firstName} {employee.lastName}
                                            {employee.jobTitle ? ` · ${employee.jobTitle}` : ""}
                                        </option>
                                    ))}
                                </select>
                            </label>

                            <button
                                disabled={saving || !employees.length}
                                className={`${primaryButtonClass} md:col-span-2`}
                            >
                                Add PIN mapping
                            </button>
                        </form>

                        {mappings.length === 0 ? (
                            <p className="rounded-xl bg-white/[0.03] p-4 text-sm text-white/65">
                                No employee PIN mappings for this device.
                            </p>
                        ) : (
                            <div className="space-y-2">
                                {mappings.map((mapping) => (
                                    <div key={mapping.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 p-3">
                                        <div>
                                            <p className="font-medium text-white">
                                                PIN {mapping.pin}
                                            </p>
                                            <p className="mt-1 text-xs text-white/65">
                                                {mapping.employee.firstName} {mapping.employee.lastName}
                                                {mapping.employee.jobTitle ? ` · ${mapping.employee.jobTitle}` : ""}
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            disabled={saving}
                                            className={buttonClass}
                                            onClick={() => void deleteMapping(mapping)}
                                        >
                                            Remove
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </>
                )}
            </section>

            <section className="space-y-3 rounded-xl border border-amber-400/20 bg-amber-400/[0.03] p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h4 className="font-semibold text-white">Unmapped device PINs</h4>
                        <p className="mt-1 text-xs text-white/65">
                            Pending punches waiting for an employee PIN mapping.
                        </p>
                    </div>

                    <span className="rounded-full bg-amber-400/10 px-3 py-1 text-xs text-amber-200">
                        {unmappedPins.reduce((total, item) => total + item.pendingCount, 0)} pending punches
                    </span>
                </div>

                {unmappedPins.length === 0 ? (
                    <p className="rounded-xl bg-white/[0.03] p-4 text-sm text-white/65">
                        No unmapped PINs. All pending punches have an employee mapping.
                    </p>
                ) : (
                    <div className="space-y-2">
                        {unmappedPins.map((item) => (
                            <div
                                key={item.pin}
                                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 p-3"
                            >
                                <div>
                                    <p className="font-medium text-white">
                                        Device PIN {item.pin}
                                    </p>
                                    <p className="mt-1 text-xs text-amber-200">
                                        {item.pendingCount} pending {item.pendingCount === 1 ? "punch" : "punches"}
                                    </p>
                                    <p className="mt-1 text-xs text-white/60">
                                        First: {dateLabel(item.firstPunchAt)}
                                    </p>
                                    <p className="text-xs text-white/60">
                                        Latest: {dateLabel(item.lastPunchAt)}
                                    </p>
                                </div>

                                <button
                                    type="button"
                                    disabled={saving || !employees.length}
                                    className={primaryButtonClass}
                                    onClick={() => {
                                        selectUnmappedPin(item.pin);
                                        document.getElementById("biometric-mapping-form")?.scrollIntoView({
                                            behavior: "smooth",
                                            block: "center",
                                        });
                                    }}
                                >
                                    Map to employee
                                </button>
                            </div>
                        ))}
                    </div>
                )}
            </section>


            <section className="space-y-3 rounded-xl border border-white/10 bg-white/[0.025] p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h4 className="font-semibold text-white">Punch history</h4>
                        <p className="mt-1 text-xs text-white/65">
                            Recent attendance events received from this biometric device.
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        {canManage && selectedDeviceId && punches.some((p) => p.status === "PENDING") && (
                            <button
                                type="button"
                                className={primaryButtonClass}
                                disabled={punchesLoading || processingAllPending || Boolean(processingPunchId)}
                                onClick={() => void processAllPending()}
                            >
                                {processingAllPending ? "Processing..." : "Process pending"}
                            </button>
                        )}
                        <button
                            type="button"
                            className={buttonClass}
                            disabled={punchesLoading || !selectedDeviceId}
                            onClick={() => void loadPunches()}
                        >
                            {punchesLoading ? "Loading..." : "Refresh history"}
                        </button>
                    </div>
                </div>

                {!selectedDeviceId ? (
                    <p className="rounded-xl bg-white/[0.03] p-4 text-sm text-white/65">
                        Select a device to view its punch history.
                    </p>
                ) : punchesLoading && punches.length === 0 ? (
                    <p className="p-4 text-sm text-white/65">
                        Loading punch history...
                    </p>
                ) : punches.length === 0 ? (
                    <p className="rounded-xl bg-white/[0.03] p-4 text-sm text-white/65">
                        No biometric punches received from this device yet.
                    </p>
                ) : (
                    <>
                        {/* Phones: one card per punch instead of a sideways-scrolling table. */}
                        <ul className="space-y-2 sm:hidden">
                            {punches.map((punch) => (
                                <li key={punch.id} className="rounded-2xl border border-white/[0.08] bg-silk/70 p-3 text-sm">
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="min-w-0">
                                            {punch.employee ? (
                                                <>
                                                    <p className="truncate font-medium text-white">
                                                        {punch.employee.firstName} {punch.employee.lastName}
                                                    </p>
                                                    <p className="truncate text-xs text-white/60">
                                                        {punch.employee.jobTitle ?? "Employee"} · PIN {punch.pin}
                                                    </p>
                                                </>
                                            ) : (
                                                <p className="text-amber-200">Unmapped PIN {punch.pin}</p>
                                            )}
                                        </div>
                                        <span
                                            className={`shrink-0 rounded-full px-2 py-1 text-xs ${punch.status === "PROCESSED"
                                                ? "bg-emerald-400/10 text-emerald-200"
                                                : punch.status === "FAILED"
                                                    ? "bg-red-400/10 text-red-200"
                                                    : punch.status === "IGNORED"
                                                        ? "bg-white/10 text-white/70"
                                                        : "bg-amber-400/10 text-amber-200"
                                                }`}
                                        >
                                            {punch.status}
                                        </span>
                                    </div>
                                    <dl className="mt-2.5 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 border-t border-white/[0.06] pt-2.5 text-xs">
                                        <dt className="text-white/60">Punch time</dt>
                                        <dd className="text-right text-white/90">{new Date(punch.occurredAt).toLocaleString()}</dd>
                                        <dt className="text-white/60">Received</dt>
                                        <dd className="text-right text-white/70">{new Date(punch.receivedAt).toLocaleString()}</dd>
                                    </dl>
                                    {punch.errorMessage && (
                                        <p className="mt-2 text-xs text-red-300">{punch.errorMessage}</p>
                                    )}
                                    <div className="mt-2.5 flex flex-wrap gap-2">
                                        {canManage && punch.status === "PENDING" && (
                                            <>
                                                <button
                                                    type="button"
                                                    disabled={saving || processingAllPending || Boolean(processingPunchId)}
                                                    className={`${primaryButtonClass} flex-1`}
                                                    onClick={() => void processPendingPunch(punch)}
                                                >
                                                    {processingPunchId === punch.id ? "Processing..." : "Process"}
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={saving || ignoring}
                                                    className={`${buttonClass} flex-1`}
                                                    onClick={() => {
                                                        setIgnoreReason("");
                                                        setIgnoringPunch(punch);
                                                    }}
                                                >
                                                    Ignore
                                                </button>
                                            </>
                                        )}
                                        {punch.status === "FAILED" && (
                                            <button
                                                type="button"
                                                disabled={saving}
                                                className={`${buttonClass} flex-1`}
                                                onClick={() => void retryPunch(punch)}
                                            >
                                                Retry
                                            </button>
                                        )}
                                        {canManage && punch.status === "FAILED" && (
                                            <button
                                                type="button"
                                                disabled={saving || ignoring}
                                                className={`${buttonClass} flex-1`}
                                                onClick={() => {
                                                    setIgnoreReason("");
                                                    setIgnoringPunch(punch);
                                                }}
                                            >
                                                Ignore
                                            </button>
                                        )}
                                        {canManage && isRecoverableIgnoredPunch(punch) && (
                                            <button
                                                type="button"
                                                disabled={saving || reprocessing}
                                                className={`${buttonClass} flex-1`}
                                                onClick={(event) => {
                                                    reprocessTriggerRef.current = event.currentTarget;
                                                    setReprocessingPunch(punch);
                                                }}
                                            >
                                                Reprocess
                                            </button>
                                        )}
                                    </div>
                                </li>
                            ))}
                        </ul>
                        <div className="hidden overflow-x-auto sm:block">
                            <table className="w-full min-w-[700px] text-left text-sm">
                                <thead>
                                    <tr className="border-b border-white/10 text-xs text-white/65">
                                        <th className="px-3 py-3">Employee</th>
                                        <th className="px-3 py-3">PIN</th>
                                        <th className="px-3 py-3">Punch time</th>
                                        <th className="px-3 py-3">Received</th>
                                        <th className="px-3 py-3">Status</th>
                                        <th className="px-3 py-3">Action</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {punches.map((punch) => (
                                        <tr key={punch.id} className="border-b border-white/5">
                                            <td className="px-3 py-3">
                                                {punch.employee ? (
                                                    <>
                                                        <p className="font-medium text-white">
                                                            {punch.employee.firstName} {punch.employee.lastName}
                                                        </p>
                                                        <p className="text-xs text-white/60">
                                                            {punch.employee.jobTitle ?? "Employee"}
                                                        </p>
                                                    </>
                                                ) : (
                                                    <span className="text-amber-200">
                                                        Unmapped PIN
                                                    </span>
                                                )}
                                            </td>

                                            <td className="px-3 py-3 text-white/80">
                                                {punch.pin}
                                            </td>

                                            <td className="px-3 py-3 text-white/80">
                                                {new Date(punch.occurredAt).toLocaleString()}
                                            </td>

                                            <td className="px-3 py-3 text-white/65">
                                                {new Date(punch.receivedAt).toLocaleString()}
                                            </td>

                                            <td className="px-3 py-3">
                                                <span
                                                    className={`rounded-full px-2 py-1 text-xs ${punch.status === "PROCESSED"
                                                        ? "bg-emerald-400/10 text-emerald-200"
                                                        : punch.status === "FAILED"
                                                            ? "bg-red-400/10 text-red-200"
                                                            : punch.status === "IGNORED"
                                                                ? "bg-white/10 text-white/70"
                                                                : "bg-amber-400/10 text-amber-200"
                                                        }`}
                                                >
                                                    {punch.status}
                                                </span>

                                                {punch.errorMessage && (
                                                    <p className="mt-1 max-w-[180px] text-xs text-red-300">
                                                        {punch.errorMessage}
                                                    </p>
                                                )}
                                            </td>
                                            <td className="px-3 py-3">
                                                <div className="flex flex-wrap gap-2">
                                                    {canManage && punch.status === "PENDING" && (
                                                        <>
                                                            <button
                                                                type="button"
                                                                disabled={saving || processingAllPending || Boolean(processingPunchId)}
                                                                className={primaryButtonClass}
                                                                onClick={() => void processPendingPunch(punch)}
                                                            >
                                                                {processingPunchId === punch.id ? "Processing..." : "Process"}
                                                            </button>
                                                            <button
                                                                type="button"
                                                                disabled={saving || ignoring}
                                                                className={buttonClass}
                                                                onClick={() => {
                                                                    setIgnoreReason("");
                                                                    setIgnoringPunch(punch);
                                                                }}
                                                            >
                                                                Ignore
                                                            </button>
                                                        </>
                                                    )}
                                                    {punch.status === "FAILED" && (
                                                        <button
                                                            type="button"
                                                            disabled={saving}
                                                            className={buttonClass}
                                                            onClick={() => void retryPunch(punch)}
                                                        >
                                                            Retry
                                                        </button>
                                                    )}
                                                    {canManage && punch.status === "FAILED" && (
                                                        <button
                                                            type="button"
                                                            disabled={saving || ignoring}
                                                            className={buttonClass}
                                                            onClick={() => {
                                                                setIgnoreReason("");
                                                                setIgnoringPunch(punch);
                                                            }}
                                                        >
                                                            Ignore
                                                        </button>
                                                    )}
                                                    {canManage && isRecoverableIgnoredPunch(punch) && (
                                                        <button
                                                            type="button"
                                                            disabled={saving || reprocessing}
                                                            className={buttonClass}
                                                            onClick={(event) => {
                                                                reprocessTriggerRef.current = event.currentTarget;
                                                                setReprocessingPunch(punch);
                                                            }}
                                                        >
                                                            Reprocess
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <p className="text-xs text-white/65">
                                Page {punchesPage} of {punchesTotalPages}
                            </p>

                            <div className="flex gap-2">
                                <button
                                    type="button"
                                    className={buttonClass}
                                    disabled={punchesPage <= 1 || punchesLoading}
                                    onClick={() => setPunchesPage((page) => page - 1)}
                                >
                                    Previous
                                </button>

                                <button
                                    type="button"
                                    className={buttonClass}
                                    disabled={punchesPage >= punchesTotalPages || punchesLoading}
                                    onClick={() => setPunchesPage((page) => page + 1)}
                                >
                                    Next
                                </button>
                            </div>
                        </div>
                    </>
                )}
            </section>


            <div className="flex justify-end">
                <button type="button" className={buttonClass} onClick={() => void loadData()}>
                    Refresh biometric data
                </button>
            </div>
            {ignoringPunch && typeof document !== "undefined" && createPortal(
            <div
                className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]"
                onClick={() => {
                    if (!ignoring) setIgnoringPunch(null);
                }}
            >
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="ignore-punch-title"
                    className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 shadow-xl"
                    onClick={(e) => e.stopPropagation()}
                >
                    <h4 id="ignore-punch-title" className="text-base font-semibold text-slate-900">
                        Ignore biometric punch
                    </h4>
                    <p className="mt-1 text-xs text-slate-600">
                        The punch stays in Punch history and audit logs, but will not create or modify attendance.
                    </p>
                    <div className="mt-4 space-y-1.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                        <p><span className="font-medium text-slate-500">Employee:</span> {ignoringPunch.employee ? `${ignoringPunch.employee.firstName} ${ignoringPunch.employee.lastName}`.trim() : "Unmapped"}</p>
                        <p><span className="font-medium text-slate-500">Device PIN:</span> {ignoringPunch.pin}</p>
                        <p><span className="font-medium text-slate-500">Punch time:</span> {new Date(ignoringPunch.occurredAt).toLocaleString()}</p>
                    </div>
                    <label className="mt-4 block text-xs font-medium text-slate-700">
                        Reason (required)
                        <textarea
                            rows={3}
                            required
                            value={ignoreReason}
                            onChange={(e) => setIgnoreReason(e.target.value)}
                            placeholder="e.g. Duplicate test punch on device"
                            className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
                        />
                    </label>
                    <div className="mt-5 flex justify-end gap-2">
                        <button
                            type="button"
                            className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
                            disabled={ignoring}
                            onClick={() => setIgnoringPunch(null)}
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            className="rounded-xl bg-red-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-red-700 disabled:opacity-50"
                            disabled={ignoring || ignoreReason.trim().length < 3}
                            onClick={() => void confirmIgnorePunch()}
                        >
                            {ignoring ? "Ignoring..." : "Ignore punch"}
                        </button>
                    </div>
                </div>
            </div>,
            document.body,
        )}
        {reprocessingPunch && typeof document !== "undefined" && createPortal(
                <div
                    className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]"
                    onClick={() => {
                        if (!reprocessing) setReprocessingPunch(null);
                    }}
                >
                    <div
                        ref={reprocessDialogRef}
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="reprocess-punch-title"
                        tabIndex={-1}
                        style={{
                            backgroundColor: "#ffffff",
                            color: "#111827",
                            colorScheme: "light",
                        }}
                        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-gray-200 p-6 shadow-2xl outline-none"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <h4
                            id="reprocess-punch-title"
                            className="text-base font-semibold"
                            style={{ color: "#111827" }}
                        >
                            Reprocess ignored biometric punch
                        </h4>
                        <p className="mt-1 text-xs" style={{ color: "#4b5563" }}>
                            This will re-run the canonical attendance processor using the original punch timestamp.
                        </p>
                        <div
                            className="mt-4 space-y-2 rounded-xl border border-gray-200 p-3.5 text-xs"
                            style={{ backgroundColor: "#ffffff", color: "#111827" }}
                        >
                            <p style={{ color: "#111827" }}>
                                <span className="font-medium" style={{ color: "#6b7280" }}>Employee:</span>{" "}
                                {reprocessingPunch.employee
                                    ? `${reprocessingPunch.employee.firstName} ${reprocessingPunch.employee.lastName}`.trim()
                                    : "Unmapped"}
                            </p>
                            <p style={{ color: "#111827" }}>
                                <span className="font-medium" style={{ color: "#6b7280" }}>Device PIN:</span>{" "}
                                {reprocessingPunch.pin}
                            </p>
                            <p style={{ color: "#111827" }}>
                                <span className="font-medium" style={{ color: "#6b7280" }}>Original punch time:</span>{" "}
                                {new Date(reprocessingPunch.occurredAt).toLocaleString()}
                            </p>
                            <p style={{ color: "#111827" }}>
                                <span className="font-medium" style={{ color: "#6b7280" }}>Ignored reason:</span>{" "}
                                {reprocessingPunch.errorMessage}
                            </p>
                        </div>
                        <div className="mt-5 flex justify-end gap-2">
                            <button
                                ref={reprocessCancelRef}
                                type="button"
                                className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
                                disabled={reprocessing}
                                onClick={() => setReprocessingPunch(null)}
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                className="rounded-xl bg-orange-500 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-orange-600 disabled:opacity-50"
                                disabled={reprocessing}
                                onClick={() => void confirmReprocessPunch()}
                            >
                                {reprocessing ? "Reprocessing..." : "Confirm reprocess"}
                            </button>
                        </div>
                    </div>
                </div>,
                document.body,
            )}
        </div>
    );
}
