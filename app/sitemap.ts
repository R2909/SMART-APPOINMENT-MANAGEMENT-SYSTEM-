import type { MetadataRoute } from "next";

import { getSiteUrl } from "@/lib/seo";
import { listDoctors } from "@/lib/services/catalog";

const STATIC_ROUTES = [
  { path: "/", changeFrequency: "daily", priority: 1 },
  { path: "/doctors", changeFrequency: "daily", priority: 0.9 },
  { path: "/assistant", changeFrequency: "monthly", priority: 0.6 },
  { path: "/login", changeFrequency: "monthly", priority: 0.3 },
  { path: "/register", changeFrequency: "monthly", priority: 0.3 },
] as const;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getSiteUrl();
  const lastModified = new Date();

  let doctorIds: string[] = [];
  try {
    const doctors = await listDoctors();
    doctorIds = doctors
      .filter((doctor) => doctor.isActive)
      .map((doctor) => doctor.id);
  } catch {
    // A catalog outage must not break sitemap generation; keep public routes.
  }

  return [
    ...STATIC_ROUTES.map((route) => ({
      url: route.path === "/" ? siteUrl : `${siteUrl}${route.path}`,
      lastModified,
      changeFrequency: route.changeFrequency,
      priority: route.priority,
    })),
    ...doctorIds.map((id) => ({
      url: `${siteUrl}/doctors/${encodeURIComponent(id)}`,
      lastModified,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
  ];
}
