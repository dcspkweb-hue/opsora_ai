import type { IconName } from "./navigation";
import { modules, type ModuleKey } from "./brand";

/** Public site URL (set NEXT_PUBLIC_APP_URL in production for correct canonical/OG/sitemap URLs). */
export const siteUrl = (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");

export const legalUpdated = "17 December 2026";

export const legalPages = [
  { href: "/privacy", label: "Privacy Policy" },
  { href: "/terms", label: "Terms of Service" },
  { href: "/cookies", label: "Cookie Policy" },
  { href: "/security", label: "Security Policy" },
] as const;

export type LandingModule = { key: ModuleKey; icon: IconName; name: string; label: string; blurb: string; points: string[] };

const extra: Record<ModuleKey, { icon: IconName; blurb: string; points: string[] }> = {
  shifts: { icon: "calendar", blurb: "Plan rosters in minutes and track attendance live, from the web, mobile or biometric devices.", points: ["Weekly roster & open shifts", "Clock-in / clock-out", "ZKTeco biometric sync"] },
  people: { icon: "users", blurb: "One home for employee records, leave, documents and job descriptions across every branch.", points: ["Employee directory", "Leave approvals", "Job descriptions"] },
  insights: { icon: "chart", blurb: "See attendance, labour cost and overtime in real time, and ask Ora anything about your data.", points: ["Attendance trends", "Branch leaderboard", "Overtime heatmap"] },
  academy: { icon: "cap", blurb: "Train your team with courses, lessons, graded quizzes and certificates they can earn.", points: ["Lessons & materials", "Graded quizzes", "Completion tracking"] },
  connect: { icon: "megaphone", blurb: "Company news and announcements that people actually read, with acknowledgements to prove it.", points: ["Posts & comments", "Read receipts", "Branch-level reach"] },
  pulse: { icon: "heart", blurb: "Run review cycles, set goals and collect feedback to keep your team growing.", points: ["Review cycles", "Goals & ratings", "Team sentiment"] },
};

export const landingModules: LandingModule[] = (Object.keys(modules) as ModuleKey[]).map((key) => ({ key, ...modules[key], ...extra[key] }));
export const copyrightYear = 2026;
