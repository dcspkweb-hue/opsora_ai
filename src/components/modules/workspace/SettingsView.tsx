"use client";

import { useState } from "react";
import { Building2, Check, KeyRound, MapPin, Plug, Shield } from "lucide-react";
import { brand } from "@/config/brand";
import { GlassCard } from "@/components/ui/GlassCard";
import { Badge, Button } from "@/components/ui/primitives";
import { Field, Input, Select, Tabs, useToast } from "@/components/ui/kit";

const tabs = [
  { id: "company", label: "Company" },
  { id: "branches", label: "Branches" },
  { id: "roles", label: "Roles & access" },
  { id: "integrations", label: "Integrations" },
] as const;
type TabId = (typeof tabs)[number]["id"];

const branches = [
  { name: "Gulberg", city: "Lahore", staff: 42, radius: 200 },
  { name: "DHA Phase 6", city: "Lahore", staff: 38, radius: 200 },
  { name: "Johar Town", city: "Lahore", staff: 35, radius: 150 },
  { name: "Bahria Town", city: "Lahore", staff: 31, radius: 250 },
];
const perms = ["View own shifts & payslips", "Approve leave", "Edit rosters", "See salaries", "Run payroll", "Manage billing & roles"];
const matrix: Record<string, boolean[]> = {
  Employee: [true, false, false, false, false, false],
  Manager: [true, true, true, false, false, false],
  Admin: [true, true, true, true, true, false],
  Owner: [true, true, true, true, true, true],
};
const integrations = [
  { name: "WhatsApp Business", desc: "Briefs, reminders and approvals", connected: true },
  { name: "ZKTeco biometric", desc: "Sync existing attendance machines", connected: false },
  { name: "Google Workspace", desc: "Single sign-on and calendars", connected: false },
  { name: "QuickBooks / Odoo", desc: "Payroll journal export", connected: false },
  { name: "POS (sales data)", desc: "Labour-to-sales analytics", connected: false },
  { name: "Bank salary files", desc: "Bank & wallet payout exports", connected: true },
];

export function SettingsView() {
  const toast = useToast();
  const [tab, setTab] = useState<TabId>("company");
  return (
    <div className="space-y-4">
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      {tab === "company" && (
        <GlassCard title="Company profile" icon={<Building2 size={15} />} delay={60}>
          <form className="grid gap-3 md:grid-cols-2" onSubmit={(e) => { e.preventDefault(); toast("Company settings saved"); }}>
            <Field label="Company name"><Input defaultValue="Al-Noor Foods (Demo)" /></Field>
            <Field label="Industry"><Select defaultValue="Restaurants">{["Restaurants", "Retail", "Factory / Textile", "School", "Clinic", "BPO", "Security"].map((i) => <option key={i}>{i}</option>)}</Select></Field>
            <Field label="Province (for labour rules)"><Select defaultValue="Punjab">{["Punjab", "Sindh", "Khyber Pakhtunkhwa", "Balochistan", "Islamabad Capital Territory"].map((p) => <option key={p}>{p}</option>)}</Select></Field>
            <Field label="Time zone"><Input defaultValue="Asia/Karachi" /></Field>
            <Field label="Currency"><Input defaultValue="PKR" /></Field>
            <Field label="Language"><Select defaultValue="English">{["English", "Urdu"].map((l) => <option key={l}>{l}</option>)}</Select></Field>
            <div className="md:col-span-2"><Button variant="gold" type="submit">Save changes</Button></div>
          </form>
        </GlassCard>
      )}
      {tab === "branches" && (
        <GlassCard title="Branches & geofences" icon={<MapPin size={15} />} delay={60} action={<Button variant="gold" className="px-3 py-1.5 text-xs" onClick={() => toast("Add-branch form with map pin: phase 1")}>Add branch</Button>}>
          <div className="grid gap-3 md:grid-cols-2">
            {branches.map((b) => (
              <div key={b.name} className="glass-inset rounded-2xl p-4">
                <div className="flex items-center justify-between"><b>{b.name}</b><Badge>{b.city}</Badge></div>
                <p className="mt-1 text-xs text-white/55">{b.staff} staff · clock-in radius {b.radius} m</p>
                <div className="mt-3 grid h-24 place-items-center rounded-xl border border-dashed border-white/15 text-xs text-white/40">Map preview</div>
              </div>
            ))}
          </div>
        </GlassCard>
      )}
      {tab === "roles" && (
        <GlassCard title="Roles & access" icon={<Shield size={15} />} delay={60}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead><tr className="text-left text-xs text-white/45"><th className="px-3 pb-2 font-medium">Permission</th>{Object.keys(matrix).map((r) => <th key={r} className="px-3 pb-2 text-center font-medium">{r}</th>)}</tr></thead>
              <tbody>
                {perms.map((p, i) => (
                  <tr key={p} className="border-t border-white/[0.06]">
                    <td className="px-3 py-2.5">{p}</td>
                    {Object.entries(matrix).map(([r, v]) => (
                      <td key={r} className="px-3 py-2.5 text-center">{v[i] ? <Check size={16} className="mx-auto text-gold-300" /> : <span className="text-white/20">—</span>}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 flex items-center gap-2 text-xs text-white/45"><KeyRound size={13} /> 2FA / OTP and SSO for Enterprise are on the roadmap.</p>
        </GlassCard>
      )}
      {tab === "integrations" && (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {integrations.map((i, n) => (
            <GlassCard key={i.name} delay={60 + n * 60} title={i.name} icon={<Plug size={15} />} action={i.connected ? <Badge tone="green">connected</Badge> : undefined}>
              <p className="text-sm text-white/60">{i.desc}</p>
              <Button variant={i.connected ? "glass" : "gold"} className="mt-3 px-3 py-1.5 text-xs" onClick={() => toast(i.connected ? `${i.name} settings` : `${i.name} connection arrives in phase 3`)}>{i.connected ? "Manage" : "Connect"}</Button>
            </GlassCard>
          ))}
        </div>
      )}
      <p className="text-center text-xs text-white/35">{brand.product} · {brand.company}</p>
    </div>
  );
}
