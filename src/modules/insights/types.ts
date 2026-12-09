/** Shapes shared by the dashboard UI, the Insights API and the Ora copilot. */
export type Kpi = { label: string; value: number; suffix?: string; prefix?: string; delta: number; hint: string };
export type TrendPoint = { label: string; attended: number; scheduled: number };
export type BranchShare = { name: string; value: number };
export type Alert = { level: "high" | "medium" | "info"; title: string; detail: string; href: string };
export type ActivityRow = { time: string; employee: string; branch: string; action: string; status: "on-time" | "late" | "open" | "done" };

export type DashboardData = {
  company: string;
  headline: { label: string; value: number; delta: number; sub: string };
  kpis: Kpi[];
  trend: TrendPoint[];
  coverage: { label: string; value: number }[];
  branchShare: BranchShare[];
  alerts: Alert[];
  activity: ActivityRow[];
  brief: string[];
};
