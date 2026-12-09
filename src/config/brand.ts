/**
 * Opsora AI brand system — single source of truth for names, colours and copy.
 * Colours are mirrored as CSS tokens in src/app/globals.css (@theme).
 */
export const brand = {
  product: "Opsora AI",
  shortName: "Opsora",
  assistant: "Ora",
  tagline: "The AI operating system for your workforce.",
  heroLine: "Every team. Every branch. One smart system.",
  company: "Dream Cyber Security (Private) Limited",
  companyShort: "DCS",
  motto: "Technology. Creativity. Innovation.",
  contact: { phone: "03165478855", email: "dcsltd.pk@gmail.com" },
  logo: "/brand/dcs-logo.png",
  colors: {
    navy: "#28245F", // Royal Navy — primary
    navyDeep: "#13112F",
    gold: "#FBAE44", // Golden Orange — accent / interactive
    goldSoft: "#FFF4E2",
    success: "#34D399",
    danger: "#F87171",
  },
} as const;

/** The six core modules + AI layer, with their brand names (proposal p.8). */
export const modules = {
  shifts: { name: "Opsora Shifts", label: "Scheduler & Attendance" },
  people: { name: "Opsora People", label: "HR Management" },
  insights: { name: "Opsora Insights", label: "Analytics" },
  academy: { name: "Opsora Academy", label: "eLearning" },
  connect: { name: "Opsora Connect", label: "News & Communication" },
  pulse: { name: "Opsora Pulse", label: "Feedback & Reviews" },
} as const;

export type ModuleKey = keyof typeof modules;
