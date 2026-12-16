/**
 * Public site URL and which pages search engines may see.
 * Only the marketing pages are public; everything behind sign-in is private.
 * Set NEXT_PUBLIC_SITE_URL (or APP_URL) to the production domain.
 */
export function siteUrl(): string {
  const raw = process.env.NEXT_PUBLIC_SITE_URL || process.env.APP_URL || "http://localhost:3000";
  return raw.replace(/\/+$/, "");
}

/** Public, indexable pages (landing + legal). Nothing else goes in the sitemap. */
export const publicPages = [
  { path: "/", priority: 1, changeFrequency: "weekly" },
  { path: "/privacy", priority: 0.3, changeFrequency: "yearly" },
  { path: "/terms", priority: 0.3, changeFrequency: "yearly" },
  { path: "/cookies", priority: 0.2, changeFrequency: "yearly" },
] as const;

/** Crawlers are kept out of the app, the API and device endpoints entirely. */
export const privatePrefixes = [
  "/api/",
  "/iclock/",
  "/dashboard",
  "/shifts",
  "/people",
  "/insights",
  "/academy",
  "/connect",
  "/pulse",
  "/automations",
  "/settings",
] as const;

/** Sign-in pages may be crawled (so the noindex tag is seen) but never indexed. */
export const authPages = ["/login", "/register", "/forgot-password", "/reset-password", "/verify-email", "/accept-invitation"] as const;

export const lastLegalUpdate = "16 December 2026";
