import type { MetadataRoute } from "next";
import { legalPages, siteUrl } from "@/config/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  return [
    { url: siteUrl, lastModified: now, changeFrequency: "weekly", priority: 1 },
    { url: `${siteUrl}/login`, lastModified: now, changeFrequency: "yearly", priority: 0.5 },
    { url: `${siteUrl}/register`, lastModified: now, changeFrequency: "yearly", priority: 0.7 },
    ...legalPages.map((p) => ({ url: `${siteUrl}${p.href}`, lastModified: now, changeFrequency: "yearly" as const, priority: 0.3 })),
  ];
}
