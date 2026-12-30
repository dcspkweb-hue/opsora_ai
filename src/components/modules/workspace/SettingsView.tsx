
"use client";

import { useEffect, useState } from "react";
import {
  Building2,
  Check,
  KeyRound,
  MapPin,
  Plug,
  Shield,
  Pencil,
  Plus,
  Users,
  CalendarDays,
  ChevronDown,
  Fingerprint,
  Power,
  MessageCircle,
  LocateFixed,
  ExternalLink,
} from "lucide-react";

import { brand } from "@/config/brand";
import { cn } from "@/lib/utils";
import { GlassCard } from "@/components/ui/GlassCard";
import { Badge, Button } from "@/components/ui/primitives";
import { Field, Input, Select, Tabs, useToast } from "@/components/ui/kit";

import {
  formatAuditAction,
  formatAuditEntity,
  formatAuditField,
  formatAuditValue,
} from "@/lib/audit-log-utils";
import { BiometricSettings } from "./BiometricSettings";
import { FeatureSettings } from "./FeatureSettings";
import { AttendanceSettings } from "./AttendanceSettings";
import { DepartmentSettings } from "./DepartmentSettings";
import { WhatsAppIntegration } from "./whatsapp/WhatsAppIntegration";
import { Toggle } from "./whatsapp/shared";
import { readPosition } from "@/lib/clock-client";

const tabs = [
  { id: "company", label: "Company" },
  { id: "branches", label: "Branches" },
  { id: "departments", label: "Departments" },
  { id: "attendance", label: "Attendance" },
  { id: "roles", label: "Roles & access" },
  { id: "invitations", label: "Invitations" },
  { id: "integrations", label: "Integrations" },
  { id: "features", label: "Features" },
  { id: "audit-logs", label: "Audit Logs" },
] as const;

/** Tabs only owners and admins see: everything here needs admin rights on the server. */
const managerTabs = new Set<string>(["departments", "attendance", "roles", "invitations", "integrations", "features", "audit-logs"]);

type TabId = (typeof tabs)[number]["id"];

type CompanyProfile = {
  id: string;
  name: string;
  industry: string | null;
  country: string;
  timezone: string;
  currency: string;
  plan: string;
  createdAt: string;
};

type Branch = {
  id: string;
  name: string;
  city: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  radiusM: number;
  /** Web clock-in/out only within radiusM of the office. */
  geofence: boolean;
  /** Owners/admins: every branch; managers: branches they manage. */
  canSetOffice: boolean;
  createdAt: string;
  _count: {
    employees: number;
    shifts: number;
  };
};

type BranchForm = {
  name: string;
  city: string;
  address: string;
  radiusM: string;
  latitude: string;
  longitude: string;
  geofence: boolean;
};

type CompanyMember = {
  id: string;
  role: "OWNER" | "ADMIN" | "MANAGER" | "EMPLOYEE";
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  user: {
    id: string;
    name: string | null;
    email: string;
    isActive: boolean;
    emailVerifiedAt: string | null;
    lastLoginAt: string | null;
  };
};

type Invitation = {
  id: string;
  email: string;
  role: "ADMIN" | "MANAGER" | "EMPLOYEE";
  expiresAt: string;
  acceptedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
  invitedBy: {
    name: string | null;
    email: string;
  } | null;
};

type AuditLog = {
  id: string;
  userId: string | null;
  action: string;
  entity: string;
  entityId: string;
  before: unknown;
  after: unknown;
  createdAt: string;
  user: {
    name: string | null;
    email: string;
  } | null;
};

const emptyBranchForm: BranchForm = {
  name: "",
  city: "",
  address: "",
  radiusM: "150",
  latitude: "",
  longitude: "",
  geofence: false,
};

const mapUrl = (latitude: string | number, longitude: string | number) =>
  `https://www.google.com/maps?q=${latitude},${longitude}`;

const perms = [
  "View own shifts & payslips",
  "Approve leave",
  "Edit rosters",
  "See salaries",
  "Run payroll",
  "Manage billing & roles",
];

const matrix: Record<string, boolean[]> = {
  Employee: [true, false, false, false, false, false],
  Manager: [true, true, true, false, false, false],
  Admin: [true, true, true, true, true, false],
  Owner: [true, true, true, true, true, true],
};

const integrations = [
  { name: "ZKTeco biometric", desc: "Sync existing attendance machines" },
  { name: "Google Workspace", desc: "Single sign-on and calendars" },
  { name: "QuickBooks / Odoo", desc: "Payroll journal export" },
  { name: "POS (sales data)", desc: "Labour-to-sales analytics" },
  { name: "Bank salary files", desc: "Bank & wallet payout exports" },
];

export function SettingsView({
  canManage,
  isManager = canManage,
  isOwner,
  initialTab,
  initialWhatsApp,
  whatsapp = true,
}: {
  canManage: boolean;
  /** WhatsApp AI is on for this company and this is the web portal, not the mobile app. */
  whatsapp?: boolean;
  /** Manager or above: also sees Integrations (WhatsApp AI). */
  isManager?: boolean;
  isOwner: boolean;
  initialTab?: string;
  /** Opens the WhatsApp integration on this view (e.g. "inbox" from a notification). */
  initialWhatsApp?: string;
}) {
  const toast = useToast();

  const [tab, setTab] = useState<TabId>(() => {
    const wanted = tabs.find((item) => item.id === initialTab);
    return wanted && (canManage || !managerTabs.has(wanted.id) || (isManager && wanted.id === "integrations")) ? wanted.id : "company";
  });

  const [profile, setProfile] = useState<CompanyProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [biometricOpen, setBiometricOpen] = useState(false);
  const [whatsappOpen, setWhatsappOpen] = useState(!!initialWhatsApp);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchesLoading, setBranchesLoading] = useState(false);
  const [branchSaving, setBranchSaving] = useState(false);
  const [branchError, setBranchError] = useState("");
  const [editingBranchId, setEditingBranchId] = useState<string | null>(null);
  const [branchForm, setBranchForm] =
    useState<BranchForm>(emptyBranchForm);
  const [showBranchForm, setShowBranchForm] = useState(false);
  /** A manager setting only the office location of a branch they manage. */
  const [officeOnly, setOfficeOnly] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locatedAccuracy, setLocatedAccuracy] = useState<number | null>(null);

  const [members, setMembers] = useState<CompanyMember[]>([]);
  const [membersLoading, setMembersLoading] = useState(false);
  const [membersError, setMembersError] = useState("");
  const [updatingMemberId, setUpdatingMemberId] = useState<string | null>(null);
  const [managerScopes, setManagerScopes] = useState<Record<string, string[]>>({});
  const [managerScopesLoading, setManagerScopesLoading] = useState<string | null>(null);
  const [managerScopesSaving, setManagerScopesSaving] = useState<string | null>(null);
  const [managerScopesError, setManagerScopesError] = useState("");

  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [auditLogsLoading, setAuditLogsLoading] = useState(false);
  const [auditLogsError, setAuditLogsError] = useState("");
  const [invitationActionId, setInvitationActionId] = useState<string | null>(null);
  const [invitationsLoading, setInvitationsLoading] = useState(false);
  const [invitationsError, setInvitationsError] = useState("");
  const [invitationEmail, setInvitationEmail] = useState("");
  const [invitationRole, setInvitationRole] =
    useState<"ADMIN" | "MANAGER" | "EMPLOYEE">("EMPLOYEE");
  const [invitationSaving, setInvitationSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadCompany() {
      try {
        setLoading(true);
        setError("");

        const response = await fetch("/api/v1/settings/company");
        const result = await response.json();

        if (!response.ok) {
          throw new Error(result?.error || "Could not load company settings.");
        }

        if (!cancelled) {
          setProfile(result);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Could not load company settings.",
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadCompany();

    return () => {
      cancelled = true;
    };
  }, []);


  useEffect(() => {
    if (tab !== "branches" && tab !== "roles") return;

    let cancelled = false;

    async function loadBranches() {
      try {
        setBranchesLoading(true);
        setBranchError("");

        const response = await fetch("/api/v1/settings/branches");
        const result = await response.json();

        if (!response.ok) {
          throw new Error(result?.error || "Could not load branches.");
        }

        if (!cancelled) {
          setBranches(result);
        }
      } catch (err) {
        if (!cancelled) {
          setBranchError(
            err instanceof Error ? err.message : "Could not load branches.",
          );
        }
      } finally {
        if (!cancelled) {
          setBranchesLoading(false);
        }
      }
    }

    loadBranches();

    return () => {
      cancelled = true;
    };
  }, [tab]);

  useEffect(() => {
    if (tab !== "roles" || !canManage) return;

    let cancelled = false;

    async function loadMembers() {
      try {
        setMembersLoading(true);
        setMembersError("");

        const response = await fetch("/api/v1/settings/members");
        const result = await response.json();

        if (!response.ok) {
          throw new Error(result?.error || "Could not load company members.");
        }

        if (!cancelled) {
          setMembers(result);
        }
      } catch (err) {
        if (!cancelled) {
          setMembersError(
            err instanceof Error ? err.message : "Could not load company members.",
          );
        }
      } finally {
        if (!cancelled) {
          setMembersLoading(false);
        }
      }
    }

    loadMembers();

    return () => {
      cancelled = true;
    };
  }, [tab, canManage]);


  useEffect(() => {
    if (tab !== "invitations" || !canManage) return;

    let cancelled = false;

    async function loadInvitations() {
      try {
        setInvitationsLoading(true);
        setInvitationsError("");

        const response = await fetch("/api/v1/settings/invitations");
        const result = await response.json();

        if (!response.ok) {
          throw new Error(result?.error || "Could not load invitations.");
        }

        if (!cancelled) {
          setInvitations(result);
        }
      } catch (err) {
        if (!cancelled) {
          setInvitationsError(
            err instanceof Error ? err.message : "Could not load invitations.",
          );
        }
      } finally {
        if (!cancelled) {
          setInvitationsLoading(false);
        }
      }
    }

    loadInvitations();

    return () => {
      cancelled = true;
    };
  }, [tab, canManage]);

  useEffect(() => {
    if (tab !== "audit-logs" || !canManage) return;

    let cancelled = false;

    async function loadAuditLogs() {
      try {
        setAuditLogsLoading(true);
        setAuditLogsError("");

        const response = await fetch("/api/v1/settings/audit-logs");
        const result = await response.json();

        if (!response.ok) {
          throw new Error(result?.error || "Could not load audit logs.");
        }

        if (!cancelled) {
          setAuditLogs(result);
        }
      } catch (err) {
        if (!cancelled) {
          setAuditLogsError(
            err instanceof Error ? err.message : "Could not load audit logs.",
          );
        }
      } finally {
        if (!cancelled) {
          setAuditLogsLoading(false);
        }
      }
    }

    loadAuditLogs();

    return () => {
      cancelled = true;
    };
  }, [tab, canManage]);


  function updateField<K extends keyof CompanyProfile>(
    key: K,
    value: CompanyProfile[K],
  ) {
    setProfile((current) =>
      current ? { ...current, [key]: value } : current,
    );
  }

  async function saveCompany(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!profile || !canManage || saving) return;

    try {
      setSaving(true);
      setError("");

      const response = await fetch("/api/v1/settings/company", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: profile.name,
          industry: profile.industry,
          country: profile.country,
          timezone: profile.timezone,
          currency: profile.currency,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result?.error || "Could not save company settings.");
      }

      setProfile(result);
      toast("Company settings saved successfully.");
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Could not save company settings.";

      setError(message);
      toast(message);
    } finally {
      setSaving(false);
    }
  }

  function updateBranchField<K extends keyof BranchForm>(
    key: K,
    value: BranchForm[K],
  ) {
    setBranchForm((current) => ({
      ...current,
      [key]: value,
    }));
  }

  function startCreateBranch() {
    setEditingBranchId(null);
    setOfficeOnly(false);
    setLocatedAccuracy(null);
    setBranchForm(emptyBranchForm);
    setBranchError("");
    setShowBranchForm(true);
  }

  function startEditBranch(branch: Branch) {
    setEditingBranchId(branch.id);
    setOfficeOnly(!canManage);
    setLocatedAccuracy(null);
    setBranchForm({
      name: branch.name,
      city: branch.city ?? "",
      address: branch.address ?? "",
      radiusM: String(branch.radiusM),
      latitude: branch.latitude === null ? "" : String(branch.latitude),
      longitude: branch.longitude === null ? "" : String(branch.longitude),
      geofence: branch.geofence,
    });
    setBranchError("");
    setShowBranchForm(true);
  }

  function cancelBranchForm() {
    setShowBranchForm(false);
    setEditingBranchId(null);
    setOfficeOnly(false);
    setLocatedAccuracy(null);
    setBranchForm(emptyBranchForm);
    setBranchError("");
  }

  /** Fills the office coordinates from this device's GPS (stand inside the office). */
  async function fillCurrentLocation() {
    if (locating) return;
    setLocating(true);
    setBranchError("");
    const position = await readPosition({ fresh: true, timeoutMs: 20_000 });
    setLocating(false);
    if (!position) {
      setBranchError(
        "Could not read your location. Allow location access for this site and turn on GPS, or enter the coordinates yourself.",
      );
      return;
    }
    setBranchForm((current) => ({
      ...current,
      latitude: position.latitude.toFixed(6),
      longitude: position.longitude.toFixed(6),
    }));
    setLocatedAccuracy(position.accuracy);
  }

  async function saveBranch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!(canManage || officeOnly) || branchSaving) return;

    const radiusM = Number(branchForm.radiusM);
    const latitude =
      branchForm.latitude.trim() === ""
        ? null
        : Number(branchForm.latitude);
    const longitude =
      branchForm.longitude.trim() === ""
        ? null
        : Number(branchForm.longitude);

    if (!Number.isInteger(radiusM) || radiusM < 50 || radiusM > 5000) {
      setBranchError("Geofence radius must be between 50 and 5000 metres.");
      return;
    }

    if (
      (latitude !== null && !Number.isFinite(latitude)) ||
      (longitude !== null && !Number.isFinite(longitude))
    ) {
      setBranchError("Enter valid GPS coordinates.");
      return;
    }

    if (
      (latitude === null) !== (longitude === null) ||
      (latitude !== null && (latitude < -90 || latitude > 90)) ||
      (longitude !== null && (longitude < -180 || longitude > 180))
    ) {
      setBranchError(
        "Enter both valid latitude and longitude values, or leave both empty.",
      );
      return;
    }

    if (branchForm.geofence && latitude === null) {
      setBranchError(
        "Set the office location first, or turn off clock-in at the office.",
      );
      return;
    }

    const office = {
      radiusM,
      latitude,
      longitude,
      geofence: branchForm.geofence,
    };
    const payload = officeOnly
      ? office
      : {
        name: branchForm.name.trim(),
        city: branchForm.city.trim() || null,
        address: branchForm.address.trim() || null,
        ...office,
      };

    try {
      setBranchSaving(true);
      setBranchError("");

      const isEditing = Boolean(editingBranchId);

      const response = await fetch(
        officeOnly
          ? `/api/v1/settings/branches/${editingBranchId}/office`
          : isEditing
            ? `/api/v1/settings/branches/${editingBranchId}`
            : "/api/v1/settings/branches",
        {
          method: officeOnly ? "PUT" : isEditing ? "PATCH" : "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result?.error ||
          (isEditing ? "Could not update branch." : "Could not create branch."),
        );
      }

      if (isEditing) {
        setBranches((current) =>
          current.map((branch) =>
            branch.id === result.id ? result : branch,
          ),
        );
      } else {
        setBranches((current) => [...current, result]);
      }

      toast(
        officeOnly
          ? "Office location saved."
          : isEditing
            ? "Branch updated successfully."
            : "Branch created successfully.",
      );
      cancelBranchForm();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Could not save branch.";

      setBranchError(message);
      toast(message);
    } finally {
      setBranchSaving(false);
    }
  }

  async function updateMemberRole(memberId: string, role: string) {
    if (!isOwner || updatingMemberId) return;

    const previousMembers = members;

    try {
      setUpdatingMemberId(memberId);

      const response = await fetch(`/api/v1/settings/members/${memberId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ role }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result?.error || "Could not update member role.");
      }

      setMembers((current) =>
        current.map((member) =>
          member.id === memberId
            ? { ...member, role: result.role }
            : member,
        ),
      );

      toast("Member role updated successfully.");
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Could not update member role.";

      setMembers(previousMembers);
      toast(message);
    } finally {
      setUpdatingMemberId(null);
    }
  }

  async function loadManagerBranches(memberId: string) {
    if (managerScopesLoading) return;

    try {
      setManagerScopesLoading(memberId);
      setManagerScopesError("");

      const response = await fetch(
        `/api/v1/settings/members/${memberId}/branches`,
      );
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result?.error || "Could not load manager branches.");
      }

      setManagerScopes((current) => ({
        ...current,
        [memberId]: result.branches.map(
          (branch: { id: string }) => branch.id,
        ),
      }));
    } catch (err) {
      setManagerScopesError(
        err instanceof Error ? err.message : "Could not load manager branches.",
      );
    } finally {
      setManagerScopesLoading(null);
    }
  }

  function toggleManagerBranch(memberId: string, locationId: string) {
    setManagerScopes((current) => {
      const selected = current[memberId] ?? [];
      const next = selected.includes(locationId)
        ? selected.filter((id) => id !== locationId)
        : [...selected, locationId];

      return { ...current, [memberId]: next };
    });
  }

  async function saveManagerBranches(memberId: string) {
    if (managerScopesSaving) return;

    try {
      setManagerScopesSaving(memberId);
      setManagerScopesError("");

      const response = await fetch(
        `/api/v1/settings/members/${memberId}/branches`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            locationIds: managerScopes[memberId] ?? [],
          }),
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result?.error || "Could not save manager branches.");
      }

      setManagerScopes((current) => ({
        ...current,
        [memberId]: result.locationIds,
      }));

      toast("Manager branch assignments saved.");
    } catch (err) {
      setManagerScopesError(
        err instanceof Error ? err.message : "Could not save manager branches.",
      );
    } finally {
      setManagerScopesSaving(null);
    }
  }

  async function sendInvitation(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!canManage || invitationSaving) return;

    try {
      setInvitationSaving(true);
      setInvitationsError("");

      const response = await fetch("/api/v1/settings/invitations", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: invitationEmail,
          role: invitationRole,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result?.error || "Could not send invitation.");
      }

      setInvitationEmail("");
      toast("Invitation sent successfully.");

      const refreshResponse = await fetch("/api/v1/settings/invitations");
      const refreshed = await refreshResponse.json();

      if (!refreshResponse.ok) {
        throw new Error(
          refreshed?.error || "Invitation sent, but the list could not refresh.",
        );
      }

      setInvitations(refreshed);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Could not send invitation.";

      setInvitationsError(message);
      toast(message);
    } finally {
      setInvitationSaving(false);
    }
  }


  async function handleInvitationAction(
    invitationId: string,
    action: "resend" | "revoke",
  ) {
    if (!canManage || invitationActionId) return;

    const invitation = invitations.find((item) => item.id === invitationId);

    if (!invitation) return;

    if (!isOwner && invitation.role === "ADMIN") {
      toast("Only the company owner can manage administrator invitations.");
      return;
    }

    try {
      setInvitationActionId(invitationId);
      setInvitationsError("");

      const response = await fetch(
        action === "resend"
          ? `/api/v1/settings/invitations/${invitationId}/resend`
          : `/api/v1/settings/invitations/${invitationId}`,
        { method: action === "resend" ? "POST" : "PATCH" },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result?.error || `Could not ${action} invitation.`);
      }

      toast(
        action === "resend"
          ? "Invitation email resent successfully."
          : "Invitation revoked successfully.",
      );

      const refreshResponse = await fetch("/api/v1/settings/invitations");
      const refreshed = await refreshResponse.json();

      if (!refreshResponse.ok) {
        throw new Error(
          refreshed?.error || "Action succeeded, but invitation history could not refresh.",
        );
      }

      setInvitations(refreshed);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : `Could not ${action} invitation.`;

      setInvitationsError(message);
      toast(message);
    } finally {
      setInvitationActionId(null);
    }
  }


  return (
    <div className="space-y-4">
      <Tabs
        tabs={canManage ? tabs : tabs.filter((item) => !managerTabs.has(item.id) || (isManager && item.id === "integrations"))}
        value={tab}
        onChange={setTab}
      />
      {tab === "company" && (
        <GlassCard
          title="Company profile"
          icon={<Building2 size={15} />}
          delay={60}
        >
          {loading ? (
            <p className="py-6 text-sm text-white/70">
              Loading company profile...
            </p>
          ) : error && !profile ? (
            <div className="space-y-3">
              <p className="text-sm text-red-300">{error}</p>
              <Button
                variant="glass"
                onClick={() => window.location.reload()}
              >
                Retry
              </Button>
            </div>
          ) : profile ? (
            <form
              className="grid gap-3 md:grid-cols-2"
              onSubmit={saveCompany}
            >
              <Field label="Company name">
                <Input
                  value={profile.name}
                  onChange={(e) => updateField("name", e.target.value)}
                  disabled={!canManage || saving}
                  required
                  maxLength={120}
                />
              </Field>

              <Field label="Industry">
                <Select
                  value={profile.industry ?? ""}
                  onChange={(e) =>
                    updateField("industry", e.target.value || null)
                  }
                  disabled={!canManage || saving}
                >
                  <option value="">Select industry</option>
                  {[
                    "Restaurants",
                    "Retail",
                    "Factory / Textile",
                    "School",
                    "Clinic",
                    "BPO",
                    "Security",
                  ].map((industry) => (
                    <option key={industry} value={industry}>
                      {industry}
                    </option>
                  ))}
                </Select>
              </Field>

              <Field label="Country">
                <Input
                  value={profile.country}
                  onChange={(e) => updateField("country", e.target.value)}
                  disabled={!canManage || saving}
                  required
                  maxLength={80}
                />
              </Field>

              <Field label="Time zone">
                <Input
                  value={profile.timezone}
                  onChange={(e) => updateField("timezone", e.target.value)}
                  disabled={!canManage || saving}
                  required
                />
              </Field>

              <Field label="Currency">
                <Input
                  value={profile.currency}
                  onChange={(e) =>
                    updateField("currency", e.target.value.toUpperCase())
                  }
                  disabled={!canManage || saving}
                  required
                  maxLength={3}
                />
              </Field>

              <div className="md:col-span-2">
                <p className="text-xs text-white/65">
                  Subscription plan: {profile.plan}
                </p>
              </div>

              {error && (
                <p className="md:col-span-2 text-sm text-red-300">
                  {error}
                </p>
              )}

              {canManage ? (
                <div className="md:col-span-2">
                  <Button
                    variant="gold"
                    type="submit"
                    disabled={saving}
                  >
                    {saving ? "Saving..." : "Save changes"}
                  </Button>
                </div>
              ) : (
                <p className="md:col-span-2 text-xs text-white/65">
                  Only company owners and administrators can edit company
                  profile settings.
                </p>
              )}
            </form>
          ) : null}
        </GlassCard>
      )}

      {tab === "branches" && (
        <GlassCard
          title="Branches & geofences"
          icon={<MapPin size={15} />}
          delay={60}
        >
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm text-white/90">
                  Manage your company locations and attendance geofence settings.
                </p>
                <p className="mt-1 text-xs text-white/60">
                  {branches.length} branch{branches.length === 1 ? "" : "es"} registered
                </p>
              </div>

              {canManage && (
                <Button
                  variant="gold"
                  type="button"
                  onClick={startCreateBranch}
                >
                  <span className="inline-flex items-center gap-2">
                    <Plus size={15} />
                    Add branch
                  </span>
                </Button>
              )}
            </div>

            {branchError && !showBranchForm && (
              <div className="rounded-xl border border-red-400/20 bg-red-400/5 p-3 text-sm text-red-300">
                {branchError}
              </div>
            )}

            {showBranchForm && (
              <form
                onSubmit={saveBranch}
                className="space-y-4 rounded-xl border border-white/10 bg-white/[0.03] p-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <h3 className="font-medium text-white">
                    {officeOnly
                      ? `Office location · ${branchForm.name}`
                      : editingBranchId
                        ? "Edit branch"
                        : "Create branch"}
                  </h3>
                  <Badge>
                    {officeOnly ? "Office" : editingBranchId ? "Editing" : "New branch"}
                  </Badge>
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  {!officeOnly && (<>
                  <Field label="Branch name">
                    <Input
                      value={branchForm.name}
                      onChange={(e) =>
                        updateBranchField("name", e.target.value)
                      }
                      placeholder="e.g. Gulberg"
                      required
                      minLength={2}
                      maxLength={120}
                      disabled={branchSaving}
                    />
                  </Field>

                  <Field label="City">
                    <Input
                      value={branchForm.city}
                      onChange={(e) =>
                        updateBranchField("city", e.target.value)
                      }
                      placeholder="e.g. Lahore"
                      maxLength={100}
                      disabled={branchSaving}
                    />
                  </Field>

                  <div className="md:col-span-2">
                    <Field label="Address">
                      <Input
                        value={branchForm.address}
                        onChange={(e) =>
                          updateBranchField("address", e.target.value)
                        }
                        placeholder="Street, area, building..."
                        maxLength={250}
                        disabled={branchSaving}
                      />
                    </Field>
                  </div>
                  </>)}

                  <div className="md:col-span-2 space-y-3 rounded-xl border border-gold-400/20 bg-gold-400/[0.04] p-3.5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="flex items-center gap-1.5 text-sm font-semibold text-white">
                          <MapPin size={15} className="text-gold-500" />
                          Office location
                        </p>
                        <p className="mt-0.5 text-xs leading-relaxed text-white/60">
                          Stand inside the office and use your current location, or
                          enter the coordinates from Google Maps.
                        </p>
                      </div>
                      <Button
                        variant="gold"
                        type="button"
                        onClick={fillCurrentLocation}
                        disabled={branchSaving || locating}
                      >
                        <span className="inline-flex items-center gap-2">
                          <LocateFixed size={15} className={locating ? "animate-pulse" : undefined} />
                          {locating ? "Finding you..." : "Use my current location"}
                        </span>
                      </Button>
                    </div>

                    {locatedAccuracy !== null && (
                      <p
                        className={cn(
                          "text-xs",
                          locatedAccuracy > 100 ? "text-amber-300" : "text-emerald-300",
                        )}
                      >
                        Location found, accurate to about {locatedAccuracy} m.
                        {locatedAccuracy > 100 &&
                          " That is rough: try again near a window or with GPS on, or check it on the map."}
                      </p>
                    )}

                    {branchForm.latitude.trim() !== "" &&
                      branchForm.longitude.trim() !== "" && (
                        <a
                          href={mapUrl(branchForm.latitude.trim(), branchForm.longitude.trim())}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-gold-600 underline-offset-2 hover:underline"
                        >
                          <ExternalLink size={12} />
                          Check this spot on Google Maps
                        </a>
                      )}

                    <Toggle
                      checked={branchForm.geofence}
                      onChange={(value) => updateBranchField("geofence", value)}
                      disabled={branchSaving}
                      label="Clock in and out only at the office"
                      hint={`Employees of this branch can use the Clock in / Clock out button only within the radius below. Their location is checked each time. Biometric punches are not affected.`}
                    />
                  </div>

                  <Field label="Geofence radius (metres)" hint="Most offices work well with 100–200 m.">
                    <Input
                      type="number"
                      min={50}
                      max={5000}
                      step={1}
                      value={branchForm.radiusM}
                      onChange={(e) =>
                        updateBranchField("radiusM", e.target.value)
                      }
                      required
                      disabled={branchSaving}
                    />
                  </Field>

                  <div className="md:col-span-2">
                    <p className="mb-2 text-xs font-medium text-white/70">
                      GPS coordinates{branchForm.geofence ? "" : " (optional)"}
                    </p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field label="Latitude">
                        <Input
                          type="number"
                          step="any"
                          min={-90}
                          max={90}
                          value={branchForm.latitude}
                          onChange={(e) =>
                            updateBranchField("latitude", e.target.value)
                          }
                          placeholder="31.5204"
                          disabled={branchSaving}
                        />
                      </Field>

                      <Field label="Longitude">
                        <Input
                          type="number"
                          step="any"
                          min={-180}
                          max={180}
                          value={branchForm.longitude}
                          onChange={(e) =>
                            updateBranchField("longitude", e.target.value)
                          }
                          placeholder="74.3587"
                          disabled={branchSaving}
                        />
                      </Field>
                    </div>
                  </div>
                </div>

                <p className="text-xs text-white/60">
                  Radius must be between 50 and 5000 metres. GPS coordinates
                  must be entered together.
                </p>

                {branchError && (
                  <p className="text-sm text-red-300">{branchError}</p>
                )}

                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="gold"
                    type="submit"
                    disabled={branchSaving}
                  >
                    {branchSaving
                      ? "Saving..."
                      : officeOnly
                        ? "Save office location"
                        : editingBranchId
                          ? "Save branch"
                          : "Create branch"}
                  </Button>

                  <Button
                    variant="glass"
                    type="button"
                    onClick={cancelBranchForm}
                    disabled={branchSaving}
                  >
                    Cancel
                  </Button>
                </div>
              </form>
            )}

            {branchesLoading ? (
              <p className="py-8 text-center text-sm text-white/65">
                Loading branches...
              </p>
            ) : branches.length === 0 ? (
              <div className="rounded-xl border border-dashed border-white/10 py-10 text-center">
                <MapPin size={25} className="mx-auto text-white/60" />
                <p className="mt-3 text-sm text-white/70">
                  No branches have been created yet.
                </p>
                {canManage && (
                  <p className="mt-1 text-xs text-white/60">
                    Use Add branch to register your first location.
                  </p>
                )}
              </div>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {branches.map((branch) => (
                  <div
                    key={branch.id}
                    className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-3">
                        <div className="rounded-lg bg-gold-400/10 p-2 text-gold-700">
                          <MapPin size={18} />
                        </div>

                        <div className="min-w-0">
                          <h3 className="font-medium text-white">
                            {branch.name}
                          </h3>
                          <p className="mt-1 text-xs text-white/65">
                            {[branch.city, branch.address]
                              .filter(Boolean)
                              .join(" · ") || "No address provided"}
                          </p>
                        </div>
                      </div>

                      {(canManage || branch.canSetOffice) && (
                        <Button
                          variant="glass"
                          type="button"
                          onClick={() => startEditBranch(branch)}
                        >
                          <span className="inline-flex items-center gap-1.5">
                            {canManage ? <Pencil size={13} /> : <MapPin size={13} />}
                            {canManage ? "Edit" : "Set office location"}
                          </span>
                        </Button>
                      )}
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-2">
                      <div className="rounded-lg bg-white/[0.035] p-3">
                        <div className="flex items-center gap-2 text-xs text-white/65">
                          <Users size={13} />
                          Employees
                        </div>
                        <p className="mt-1 text-lg font-semibold text-white">
                          {branch._count.employees}
                        </p>
                      </div>

                      <div className="rounded-lg bg-white/[0.035] p-3">
                        <div className="flex items-center gap-2 text-xs text-white/65">
                          <CalendarDays size={13} />
                          Shifts
                        </div>
                        <p className="mt-1 text-lg font-semibold text-white">
                          {branch._count.shifts}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-3">
                      <span className="text-xs text-white/65">
                        Geofence radius
                      </span>
                      <Badge>{branch.radiusM} metres</Badge>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-white/65">
                        Clock-in at the office
                      </span>
                      {branch.geofence ? (
                        <Badge tone="green">Required</Badge>
                      ) : (
                        <Badge>Off</Badge>
                      )}
                    </div>

                    {branch.latitude !== null && branch.longitude !== null ? (
                      <a
                        href={mapUrl(branch.latitude, branch.longitude)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-2 inline-flex items-center gap-1.5 text-xs text-white/60 underline-offset-2 hover:text-gold-600 hover:underline"
                      >
                        <ExternalLink size={12} />
                        GPS: {branch.latitude}, {branch.longitude}
                      </a>
                    ) : (
                      <p className="mt-2 text-xs text-white/50">
                        Office location not set.
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}

            {!canManage && (
              <p className="text-xs text-white/60">
                Only company owners and administrators can create or rename
                branches. Managers can set the office location of the branches
                they manage.
              </p>
            )}

            <p className="text-xs text-white/60">
              When clock-in at the office is required, the Clock in / Clock out
              button checks the employee&apos;s location against the office and
              its radius. The location of every web clock-in and clock-out is
              saved with the attendance record.
            </p>
          </div>
        </GlassCard>
      )}


      {tab === "roles" && (
        <GlassCard
          title="Roles & access"
          icon={<Shield size={15} />}
          delay={60}
        >
          <div className="space-y-4">
            <div>
              <p className="text-sm text-white/80">
                Manage roles assigned to members of this organization.
              </p>
              <p className="mt-1 text-xs text-white/60">
                Role changes apply to this organization only.
              </p>
            </div>

            {membersLoading ? (
              <p className="py-8 text-center text-sm text-white/65">
                Loading company members...
              </p>
            ) : membersError ? (
              <div className="space-y-3 rounded-xl border border-red-400/15 bg-red-400/5 p-4">
                <p className="text-sm text-red-300">{membersError}</p>
                <Button
                  variant="glass"
                  onClick={() => setTab("company")}
                >
                  Close
                </Button>
              </div>
            ) : members.length === 0 ? (
              <div className="rounded-xl border border-dashed border-white/10 py-10 text-center">
                <Users size={25} className="mx-auto text-white/60" />
                <p className="mt-3 text-sm text-white/70">
                  No organization members found.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {members.map((member) => {
                  const displayName =
                    member.user.name?.trim() || member.user.email;

                  const accountActive = member.user.isActive;
                  const membershipActive = member.isActive;

                  return (
                    <div
                      key={member.id}
                      className="flex flex-col gap-4 rounded-xl border border-white/[0.08] bg-white/[0.025] p-4 md:flex-row md:items-center md:justify-between"
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        <div className="grid size-10 shrink-0 place-items-center rounded-full bg-gold-400/10 text-sm font-semibold text-gold-700">
                          {displayName.charAt(0).toUpperCase()}
                        </div>

                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-white">
                            {displayName}
                          </p>
                          <p className="truncate text-xs text-white/65">
                            {member.user.email}
                          </p>

                          <div className="mt-2 flex flex-wrap items-center gap-2">
                            <Badge>
                              {membershipActive
                                ? "Membership active"
                                : "Membership inactive"}
                            </Badge>
                            <Badge>
                              {accountActive
                                ? "Account active"
                                : "Account disabled"}
                            </Badge>
                            {!member.user.emailVerifiedAt && (
                              <Badge>Email unverified</Badge>
                            )}
                          </div>

                          <p className="mt-2 text-xs text-white/60">
                            Last login:{" "}
                            {member.user.lastLoginAt
                              ? new Date(member.user.lastLoginAt).toLocaleString()
                              : "Never"}
                          </p>
                        </div>
                      </div>

                      <div className="w-full shrink-0 md:w-48">
                        <Field label="Organization role">
                          {isOwner && member.role !== "OWNER" && membershipActive ? (
                            <Select
                              value={member.role}
                              disabled={updatingMemberId === member.id}
                              onChange={(event) =>
                                updateMemberRole(member.id, event.target.value)
                              }
                            >
                              <option value="EMPLOYEE">Employee</option>
                              <option value="MANAGER">Manager</option>
                              <option value="ADMIN">Admin</option>
                            </Select>
                          ) : (
                            <div className="rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-white/90">
                              {member.role}
                              {member.role === "OWNER" && (
                                <span className="ml-2 text-xs text-gold-700">
                                  Protected
                                </span>
                              )}
                            </div>
                          )}
                        </Field>
                        {updatingMemberId === member.id && (
                          <p className="mt-1 text-xs text-white/60">
                            Updating role...
                          </p>
                        )}

                        {canManage &&
                          member.role === "MANAGER" &&
                          membershipActive &&
                          accountActive && (
                            <div className="mt-4 border-t border-white/10 pt-4">
                              <p className="mb-2 text-sm font-medium text-white">
                                Assigned branches
                              </p>

                              {managerScopes[member.id] === undefined ? (
                                <Button
                                  type="button"
                                  variant="gold"
                                  disabled={managerScopesLoading !== null}
                                  onClick={() => loadManagerBranches(member.id)}
                                >
                                  {managerScopesLoading === member.id
                                    ? "Loading..."
                                    : "Manage branches"}
                                </Button>
                              ) : (
                                <>
                                  {branchesLoading ? (
                                    <p className="text-xs text-white/65">
                                      Loading company branches...
                                    </p>
                                  ) : branches.length === 0 ? (
                                    <p className="text-xs text-white/65">
                                      No branches available. Add branches first.
                                    </p>
                                  ) : (
                                    <div className="max-h-48 space-y-2 overflow-y-auto rounded-lg border border-white/10 p-3">
                                      {branches.map((branch) => (
                                        <label
                                          key={branch.id}
                                          className="flex cursor-pointer items-center gap-2 text-sm text-white/90"
                                        >
                                          <input
                                            type="checkbox"
                                            checked={managerScopes[member.id]?.includes(branch.id) ?? false}
                                            disabled={managerScopesSaving === member.id}
                                            onChange={() =>
                                              toggleManagerBranch(member.id, branch.id)
                                            }
                                            className="accent-gold-400"
                                          />
                                          <span>
                                            {branch.name}
                                            {branch.city ? ` · ${branch.city}` : ""}
                                          </span>
                                        </label>
                                      ))}
                                    </div>
                                  )}

                                  <div className="mt-3 flex flex-wrap items-center gap-2">
                                    <Button
                                      type="button"
                                      disabled={
                                        managerScopesSaving !== null ||
                                        branchesLoading
                                      }
                                      onClick={() => saveManagerBranches(member.id)}
                                    >
                                      {managerScopesSaving === member.id
                                        ? "Saving..."
                                        : "Save assignments"}
                                    </Button>
                                  </div>
                                </>
                              )}

                              {managerScopesError && (
                                <p className="mt-2 text-xs text-red-400">
                                  {managerScopesError}
                                </p>
                              )}
                            </div>
                          )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {!isOwner && (
              <p className="text-xs text-white/60">
                Only the company owner can change organization member roles.
              </p>
            )}

            <p className="flex items-center gap-2 text-xs text-white/60">
              <KeyRound size={13} />
              2FA / OTP and SSO for Enterprise are on the roadmap.
            </p>
          </div>
        </GlassCard>
      )}


      {tab === "invitations" && (
        <GlassCard
          title="Organization invitations"
          icon={<Users size={15} />}
          delay={60}
        >
          <div className="space-y-5">
            <div>
              <p className="text-sm text-white/80">
                Invite people to join this organization by email.
              </p>
              <p className="mt-1 text-xs text-white/60">
                Invitations expire after 7 days. Each invitation can only be accepted once.
              </p>
            </div>

            <form
              onSubmit={sendInvitation}
              className="grid gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4 md:grid-cols-[1fr_180px_auto] md:items-end"
            >
              <Field label="Email address">
                <Input
                  type="email"
                  value={invitationEmail}
                  onChange={(event) => setInvitationEmail(event.target.value)}
                  placeholder="employee@company.com"
                  required
                  maxLength={254}
                  disabled={invitationSaving}
                />
              </Field>

              <Field label="Organization role">
                <Select
                  value={invitationRole}
                  onChange={(event) =>
                    setInvitationRole(
                      event.target.value as "ADMIN" | "MANAGER" | "EMPLOYEE",
                    )
                  }
                  disabled={invitationSaving}
                >
                  <option value="EMPLOYEE">Employee</option>
                  <option value="MANAGER">Manager</option>
                  {isOwner && <option value="ADMIN">Admin</option>}
                </Select>
              </Field>

              <Button type="submit" disabled={invitationSaving}>
                <span className="inline-flex items-center gap-2">
                  <Plus size={15} />
                  {invitationSaving ? "Sending..." : "Send invitation"}
                </span>
              </Button>
            </form>

            {invitationsError && (
              <div className="rounded-xl border border-red-400/15 bg-red-400/5 p-3">
                <p className="text-sm text-red-300">{invitationsError}</p>
              </div>
            )}

            <div>
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white">
                  Invitation history
                </h3>
                <Badge>{invitations.length} total</Badge>
              </div>

              {invitationsLoading ? (
                <p className="py-8 text-center text-sm text-white/65">
                  Loading invitations...
                </p>
              ) : invitations.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/10 py-10 text-center">
                  <Users size={24} className="mx-auto text-white/60" />
                  <p className="mt-3 text-sm text-white/70">
                    No invitations have been sent yet.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {invitations.map((invitation) => {
                    const status = invitation.acceptedAt
                      ? "Accepted"
                      : invitation.revokedAt
                        ? "Revoked"
                        : new Date(invitation.expiresAt) <= new Date()
                          ? "Expired"
                          : "Pending";

                    return (
                      <div
                        key={invitation.id}
                        className="flex flex-col gap-3 rounded-xl border border-white/[0.08] bg-white/[0.025] p-4 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0">
                          <p className="break-all text-sm font-medium text-white">
                            {invitation.email}
                          </p>
                          <div className="mt-2 flex flex-wrap items-center gap-2">
                            <Badge>{invitation.role}</Badge>
                            <Badge>{status}</Badge>
                          </div>
                          <p className="mt-2 text-xs text-white/60">
                            Invited{" "}
                            {new Date(invitation.createdAt).toLocaleDateString()}
                            {" · "}
                            Expires{" "}
                            {new Date(invitation.expiresAt).toLocaleDateString()}
                          </p>
                          {invitation.invitedBy && (
                            <p className="mt-1 text-xs text-white/60">
                              Sent by{" "}
                              {invitation.invitedBy.name ||
                                invitation.invitedBy.email}
                            </p>
                          )}
                        </div>
                        {(status === "Pending" || status === "Expired") &&
                          (isOwner || invitation.role !== "ADMIN") && (
                            <div className="flex shrink-0 flex-wrap gap-2">
                              <Button
                                type="button"
                                variant="glass"
                                disabled={invitationActionId !== null}
                                onClick={() =>
                                  handleInvitationAction(invitation.id, "resend")
                                }
                              >
                                {invitationActionId === invitation.id
                                  ? "Processing..."
                                  : "Resend"}
                              </Button>

                              <Button
                                type="button"
                                variant="glass"
                                disabled={invitationActionId !== null}
                                onClick={() =>
                                  handleInvitationAction(invitation.id, "revoke")
                                }
                              >
                                Revoke
                              </Button>
                            </div>
                          )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </GlassCard>
      )}

      {tab === "departments" && canManage && (
        <GlassCard
          title="Departments"
          icon={<Building2 size={15} />}
        >
          <DepartmentSettings canManage={canManage} />
        </GlassCard>
      )}

      {tab === "attendance" && canManage && (
        <GlassCard
          title="Attendance settings"
          icon={<CalendarDays size={15} />}
        >
          <AttendanceSettings canManage={canManage} />
        </GlassCard>
      )}

      {tab === "integrations" && (
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {/* WhatsApp AI: link a phone by QR code; opens its panel below. Web portal only. */}
            {whatsapp && (
            <button
              type="button"
              onClick={() => setWhatsappOpen((open) => !open)}
              aria-expanded={whatsappOpen}
              aria-controls="whatsapp-details"
              className={cn(
                "group animate-reveal rounded-3xl border p-5 text-left shadow-[0_10px_30px_-18px_rgba(4,120,87,0.55)] transition hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500",
                whatsappOpen
                  ? "border-emerald-600 bg-gradient-to-br from-emerald-600 to-emerald-700 text-[#fffdf9]"
                  : "border-emerald-500/40 bg-gradient-to-br from-emerald-50 to-emerald-100/70 text-emerald-900 hover:border-emerald-500/70",
              )}
            >
              <span className="flex items-center gap-2.5">
                <span className={cn("grid h-8 w-8 place-items-center rounded-xl", whatsappOpen ? "bg-[#fffdf9]/15" : "bg-emerald-600 text-[#fffdf9]")}>
                  <MessageCircle size={16} />
                </span>
                <b className="flex-1 text-sm">WhatsApp AI</b>
                <ChevronDown size={16} className={cn("transition-transform", whatsappOpen && "rotate-180")} />
              </span>
              <span className={cn("mt-3 block text-sm", whatsappOpen ? "text-[#fffdf9]/85" : "text-emerald-900/75")}>
                Link by QR code. AI replies, follow-ups and calls
              </span>
              <span className="mt-2 flex items-center justify-between gap-2">
                <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold", whatsappOpen ? "bg-[#fffdf9]/15" : "bg-emerald-600 text-[#fffdf9]")}>
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-current" /> New
                </span>
                <span className={cn("text-xs font-medium", whatsappOpen ? "text-[#fffdf9]/85" : "text-emerald-800")}>
                  {whatsappOpen ? "Hide details" : "Set up"}
                </span>
              </span>
            </button>
            )}

            {canManage && (
              <>
                {/* The live integration: a green card that opens its details below. */}
                <button
                  type="button"
                  onClick={() => setBiometricOpen((open) => !open)}
                  aria-expanded={biometricOpen}
                  aria-controls="biometric-details"
                  className={cn(
                    "group animate-reveal rounded-3xl border p-5 text-left shadow-[0_10px_30px_-18px_rgba(4,120,87,0.55)] transition hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500",
                    biometricOpen
                      ? "border-emerald-600 bg-gradient-to-br from-emerald-600 to-emerald-700 text-[#fffdf9]"
                      : "border-emerald-500/40 bg-gradient-to-br from-emerald-50 to-emerald-100/70 text-emerald-900 hover:border-emerald-500/70",
                  )}
                >
                  <span className="flex items-center gap-2.5">
                    <span className={cn("grid h-8 w-8 place-items-center rounded-xl", biometricOpen ? "bg-[#fffdf9]/15" : "bg-emerald-600 text-[#fffdf9]")}>
                      <Fingerprint size={16} />
                    </span>
                    <b className="flex-1 text-sm">ZKTeco biometric</b>
                    <ChevronDown size={16} className={cn("transition-transform", biometricOpen && "rotate-180")} />
                  </span>
                  <span className={cn("mt-3 block text-sm", biometricOpen ? "text-[#fffdf9]/85" : "text-emerald-900/75")}>
                    Sync existing attendance machines
                  </span>
                  <span className="mt-2 flex items-center justify-between gap-2">
                    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold", biometricOpen ? "bg-[#fffdf9]/15" : "bg-emerald-600 text-[#fffdf9]")}>
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-current" /> Active
                    </span>
                    <span className={cn("text-xs font-medium", biometricOpen ? "text-[#fffdf9]/85" : "text-emerald-800")}>
                      {biometricOpen ? "Hide details" : "View details"}
                    </span>
                  </span>
                </button>
              </>
            )}

            {integrations
              .filter((integration) => integration.name !== "ZKTeco biometric")
              .map((integration, index) => (
                <GlassCard
                  key={integration.name}
                  delay={60 + index * 60}
                  title={integration.name}
                  icon={<Plug size={15} />}
                >
                  <p className="text-sm text-white/70">{integration.desc}</p>
                  <Badge>Not configured</Badge>
                </GlassCard>
              ))}
          </div>

          {whatsapp && whatsappOpen && (
            <div id="whatsapp-details" className="min-w-0">
              <GlassCard title="WhatsApp AI" icon={<MessageCircle size={15} />} action={<Badge tone="green">ElevenLabs voice</Badge>}>
                <WhatsAppIntegration initialView={initialWhatsApp} />
              </GlassCard>
            </div>
          )}

          {canManage && biometricOpen && (
            <div id="biometric-details">
              <GlassCard
                title="ZKTeco biometric"
                icon={<Fingerprint size={15} />}
                action={<Badge tone="green">Active</Badge>}
              >
                <BiometricSettings canManage={canManage} />
              </GlassCard>
            </div>
          )}
        </div>
      )}

      {tab === "features" && canManage && (
        <GlassCard title="Features" icon={<Power size={15} />}>
          <FeatureSettings />
        </GlassCard>
      )}

      {tab === "audit-logs" && canManage && (
        <GlassCard
          title="Audit Logs"
          icon={<Shield size={15} />}
        >
          <p className="mb-4 text-sm text-white/65">
            Recent activity and changes across your workspace.
            Showing the latest 100 records.
          </p>

          {auditLogsLoading ? (
            <p className="text-sm text-white/65">Loading audit logs...</p>
          ) : auditLogsError ? (
            <p className="text-sm text-red-400">{auditLogsError}</p>
          ) : auditLogs.length === 0 ? (
            <p className="text-sm text-white/65">
              No audit records found.
            </p>
          ) : (
            <div className="space-y-3">
              {auditLogs.map((log) => (
                <div
                  key={log.id}
                  className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-4"
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <p className="break-all text-sm font-semibold text-white">
                        {formatAuditAction(log.action)}
                      </p>
                      <p className="mt-1 text-xs text-white/65">
                        {log.user?.name || log.user?.email || "System"}
                        {" · "}
                        {formatAuditEntity(log.entity)}
                        {" · "}
                        ID: {log.entityId}
                      </p>
                    </div>

                    <span className="shrink-0 text-xs text-white/60">
                      {new Date(log.createdAt).toLocaleString()}
                    </span>
                  </div>

                  {(log.before !== null || log.after !== null) && (
                    <div className="mt-3 grid gap-3 md:grid-cols-2">
                      {(
                        [
                          { label: "Before", value: log.before },
                          { label: "After", value: log.after },
                        ] as const
                      ).map(({ label, value }) => {
                        if (value === null) return null;

                        const entries =
                          typeof value === "object" && !Array.isArray(value)
                            ? Object.entries(value as Record<string, unknown>)
                            : [["Details", value] as [string, unknown]];

                        return (
                          <div
                            key={label}
                            className="rounded-lg border border-white/10 bg-white/5 p-3"
                          >
                            <p className="mb-2 text-xs font-semibold text-white/70">
                              {label}
                            </p>

                            <div className="space-y-2">
                              {entries.map(([field, fieldValue]) => (
                                <div
                                  key={field}
                                  className="flex flex-col gap-1 border-b border-white/5 pb-2 last:border-0 last:pb-0 sm:flex-row sm:justify-between"
                                >
                                  <span className="text-xs text-white/65">
                                    {formatAuditField(field)}
                                  </span>

                                  <span className="break-words text-xs font-medium text-white/90 sm:text-right">
                                    {formatAuditValue(fieldValue, field)}
                                  </span>
                                </div>
                              ))}
                            </div>

                            <details className="mt-3 border-t border-white/10 pt-2">
                              <summary className="cursor-pointer text-xs text-white/60 hover:text-white/80">
                                View raw data
                              </summary>

                              <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-white/5 p-3 text-xs text-white/70">
                                {JSON.stringify(value, null, 2)}
                              </pre>
                            </details>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </GlassCard>
      )}
      <p className="text-center text-xs text-white/60">
        {brand.product} · {brand.company}
      </p>
    </div>
  );
}
