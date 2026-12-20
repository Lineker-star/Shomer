import type { MetadataRoute } from "next";
import { getEnv } from "@/env";
import { siteUrl } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  // Only production is indexable; dev/staging are never crawled.
  if (getEnv().APP_ENV !== "production") {
    return { rules: { userAgent: "*", disallow: "/" } };
  }
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/*/search", "/*/dev/"] },
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
