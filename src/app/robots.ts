import type { MetadataRoute } from "next";
import { siteUrl } from "@/config/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: ["/", "/privacy", "/terms", "/cookies", "/security"], disallow: ["/api/", "/dashboard", "/settings", "/people", "/shifts", "/insights", "/academy", "/connect", "/pulse", "/automations"] },
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
