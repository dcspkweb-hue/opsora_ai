/**
 * Company feature flags. An owner or admin can switch any of these off for
 * their whole company from Settings → Features. Everything is on by default:
 * only switched-off keys are stored, as `false`, in `Company.featureFlags`.
 */
export const features = [
  { key: "shifts", label: "Shifts & attendance", description: "Rosters, open shifts, clock-in and live attendance.", href: "/shifts" },
  { key: "people", label: "People", description: "Employee directory, leave requests and documents.", href: "/people" },
  { key: "insights", label: "Insights", description: "Labour analytics and attendance reports for managers.", href: "/insights" },
  { key: "academy", label: "Academy", description: "Courses, materials and quizzes for staff training.", href: "/academy" },
  { key: "connect", label: "Connect", description: "Announcements and the company news feed.", href: "/connect" },
  { key: "pulse", label: "Pulse", description: "Reviews, ratings and goals.", href: "/pulse" },
  { key: "tasks", label: "Task boards", description: "Trello-style boards, cards and progress for every team.", href: "/tasks" },
  { key: "chat", label: "Team chat", description: "One-to-one and group conversations inside the company.", href: "/chat" },
  { key: "tickets", label: "Tickets", description: "Raise requests, assign an owner and track them to done.", href: "/tickets" },
  { key: "payroll", label: "Payroll", description: "Month-end salaries from attendance and leave, approvals and CSV export.", href: "/payroll" },
  { key: "automations", label: "Automations", description: "Rules that act on attendance and leave for you.", href: "/automations" },
  { key: "whatsapp", label: "WhatsApp AI", description: "Link WhatsApp, let the AI answer messages, follow up and take calls.", href: null },
  { key: "ora", label: "Ora AI assistant", description: "The Ask Ora panel and its suggested actions.", href: null },
] as const;

export type FeatureKey = (typeof features)[number]["key"];
export type FeatureFlags = Record<FeatureKey, boolean>;

const featureKeys = new Set<string>(features.map((f) => f.key));

export function isFeatureKey(value: string): value is FeatureKey {
  return featureKeys.has(value);
}

/** Turn the stored JSON (only `false` entries matter) into a full on/off map. */
export function resolveFeatureFlags(stored: unknown): FeatureFlags {
  const raw = stored && typeof stored === "object" && !Array.isArray(stored) ? (stored as Record<string, unknown>) : {};
  return Object.fromEntries(features.map((f) => [f.key, raw[f.key] !== false])) as FeatureFlags;
}

/** Features offered only on the web portal, never inside the Opsora mobile app. */
export const WEB_ONLY_FEATURES: readonly FeatureKey[] = ["whatsapp"];

/** The Opsora mobile app adds "OpsoraApp/<version>" to its WebView user agent. */
export function isMobileApp(userAgent: string | null | undefined) {
  return !!userAgent && /\bOpsoraApp\//.test(userAgent);
}

/** In the mobile app, web-only features count as off (menus, APIs and notifications follow). */
export function featuresForClient(flags: FeatureFlags, userAgent: string | null | undefined): FeatureFlags {
  if (!isMobileApp(userAgent)) return flags;
  const out = { ...flags };
  for (const key of WEB_ONLY_FEATURES) out[key] = false;
  return out;
}

/** The feature a page path belongs to, if any (e.g. "/academy/manage" → "academy"). */
export function featureForPath(pathname: string): FeatureKey | null {
  const hit = features.find((f) => f.href && (pathname === f.href || pathname.startsWith(`${f.href}/`)));
  return hit ? hit.key : null;
}

/**
 * API prefixes owned by exactly one module. Shared endpoints (employees,
 * leaves, attendance, dashboard, settings) are never blocked, so switching a
 * module off cannot break the modules that stay on.
 */
const apiPrefixes: [string, FeatureKey][] = [
  ["/api/v1/shifts", "shifts"],
  ["/api/v1/courses", "academy"],
  ["/api/v1/posts", "connect"],
  ["/api/v1/reviews", "pulse"],
  ["/api/v1/review-cycles", "pulse"],
  ["/api/v1/goals", "pulse"],
  ["/api/v1/ai", "ora"],
  ["/api/v1/tasks", "tasks"],
  ["/api/v1/chat", "chat"],
  ["/api/v1/tickets", "tickets"],
  ["/api/v1/payroll", "payroll"],
  ["/api/v1/integrations/whatsapp", "whatsapp"],
];

export function featureForApiPath(pathname: string): FeatureKey | null {
  const hit = apiPrefixes.find(([prefix]) => pathname === prefix || pathname.startsWith(`${prefix}/`));
  return hit ? hit[1] : null;
}
