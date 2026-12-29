import type { ModuleKey } from "./brand";

export type NavItem = { href: string; label: string; icon: IconName; module?: ModuleKey; managerOnly?: boolean };
export type IconName = "home" | "calendar" | "users" | "chart" | "cap" | "megaphone" | "heart" | "bolt" | "settings" | "kanban" | "chat" | "ticket" | "clock" | "wallet";

/** Sidebar navigation. Grouped like the reference design (main / modules / workspace). */
export const navigation: { title?: string; items: NavItem[] }[] = [
  { items: [{ href: "/dashboard", label: "Command Centre", icon: "home", managerOnly: true }] },
  {
    title: "Modules",
    items: [
      { href: "/shifts", label: "Shifts", icon: "calendar", module: "shifts" },
      { href: "/attendance", label: "Attendance", icon: "clock", module: "shifts" },
      { href: "/people", label: "People", icon: "users", module: "people" },
      { href: "/insights", label: "Insights", icon: "chart", module: "insights", managerOnly: true },
      { href: "/payroll", label: "Payroll", icon: "wallet", managerOnly: true },
      { href: "/academy", label: "Academy", icon: "cap", module: "academy" },
      { href: "/connect", label: "Connect", icon: "megaphone", module: "connect" },
      { href: "/pulse", label: "Pulse", icon: "heart", module: "pulse" },
    ],
  },
  {
    title: "Teamwork",
    items: [
      { href: "/tasks", label: "Tasks", icon: "kanban" },
      { href: "/chat", label: "Chat", icon: "chat" },
      { href: "/tickets", label: "Tickets", icon: "ticket" },
    ],
  },
  {
    title: "Workspace",
    items: [
      { href: "/automations", label: "Automations", icon: "bolt", managerOnly: true },
      { href: "/settings", label: "Settings", icon: "settings" },
    ],
  },
];
