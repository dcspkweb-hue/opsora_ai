import "server-only";
import type { DashboardData } from "./types";

/**
 * Opsora Insights — Analytics.
 *
 * BOILERPLATE: returns realistic demo data so the UI works before a database is connected.
 * TODO(phase 1): replace each block with tenant-scoped Prisma queries (see the MVP's
 * `companySnapshot()` for the exact queries: shifts, attendance, leave, enrollments, reviews).
 */
export async function getDashboard(companyName = "Al-Noor Foods (Demo)"): Promise<DashboardData> {
  return {
    company: companyName,
    headline: { label: "Staff on shift now", value: 312, delta: 4.8, sub: "of 340 scheduled · 14 branches" },
    kpis: [
      { label: "Attendance today", value: 91.7, suffix: "%", delta: 2.1, hint: "vs last week" },
      { label: "Late arrivals", value: 18, delta: -12.5, hint: "vs 7-day average" },
      { label: "Labour cost / sales", value: 17.8, suffix: "%", delta: -0.6, hint: "this month" },
      { label: "Training complete", value: 82, suffix: "%", delta: 9, hint: "this month" },
    ],
    trend: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].map((label, i) => ({
      label,
      scheduled: 300 + Math.round(Math.sin(i / 2) * 12) + i * 3,
      attended: 262 + Math.round(Math.sin(i / 1.6) * 16) + i * 4,
    })),
    coverage: [
      { label: "Mon", value: 88 },
      { label: "Tue", value: 92 },
      { label: "Wed", value: 86 },
      { label: "Thu", value: 94 },
      { label: "Fri", value: 79 },
      { label: "Sat", value: 83 },
      { label: "Sun", value: 91 },
    ],
    branchShare: [
      { name: "Gulberg", value: 26 },
      { name: "DHA Phase 6", value: 21 },
      { name: "Johar Town", value: 18 },
      { name: "Bahria Town", value: 15 },
      { name: "Model Town", value: 12 },
      { name: "Others", value: 8 },
    ],
    alerts: [
      { level: "high", title: "Possible buddy punching", detail: "DHA Phase 6 · 3 clock-ins from one device in 2 min", href: "/shifts" },
      { level: "high", title: "2 uncovered evening shifts", detail: "Bahria Town · Sat 16:00–00:00", href: "/shifts" },
      { level: "medium", title: "Overtime 41% above forecast", detail: "Johar Town · suggest 2 part-timers Fri–Sun", href: "/insights" },
      { level: "info", title: "7 hygiene certificates expiring", detail: "Refresher auto-assigned in Academy", href: "/academy" },
    ],
    activity: [
      { time: "09:02", employee: "Usman Tariq", branch: "Gulberg", action: "Clocked in (GPS verified)", status: "on-time" },
      { time: "09:14", employee: "Ayesha Mirza", branch: "Johar Town", action: "Clocked in", status: "late" },
      { time: "09:20", employee: "—", branch: "Bahria Town", action: "Evening shift still open", status: "open" },
      { time: "09:31", employee: "Hamza Javed", branch: "DHA Phase 6", action: "Completed Food Safety course", status: "done" },
      { time: "09:40", employee: "Sana Malik", branch: "Head Office", action: "Approved 2 leave requests", status: "done" },
    ],
    brief: [
      "28 staff not yet clocked in across 5 branches.",
      "2 uncovered evening shifts at Bahria Town.",
      "December payroll is ready for review.",
    ],
  };
}
