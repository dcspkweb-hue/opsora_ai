import type { MetadataRoute } from "next";
import { publicPages, siteUrl } from "@/config/seo";

/** sitemap.xml — only the public landing and legal pages. Nothing behind sign-in. */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteUrl();
  return publicPages.map((p) => ({
    url: `${base}${p.path === "/" ? "" : p.path}`,
    changeFrequency: p.changeFrequency,
    priority: p.priority,
  }));
}
