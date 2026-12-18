import type { MetadataRoute } from "next";

import { getSiteUrl } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  const siteUrl = getSiteUrl();
  return {
    rules: {
      userAgent: "*",
      // `/doctors` is public; the explicit allow keeps it crawlable while
      // `/doctor` (staff workspace) stays disallowed.
      allow: ["/", "/doctors"],
      disallow: ["/admin", "/doctor", "/account", "/appointments", "/api/"],
    },
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  };
}
