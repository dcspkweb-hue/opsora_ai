import type { MetadataRoute } from "next";
import { privatePrefixes, siteUrl } from "@/config/seo";

/** robots.txt — crawl the marketing pages only; the app, API and device endpoints stay out. */
export default function robots(): MetadataRoute.Robots {
  const base = siteUrl();
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: [...privatePrefixes] }],
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
