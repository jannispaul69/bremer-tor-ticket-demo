import type { MetadataRoute } from "next";
import { getUpcomingEvents, isConfigured } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const site = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
  const base = ["", "/gutscheine", "/feiern"].map((p) => ({ url: `${site}${p}` }));
  if (isConfigured()) { const { getAreas } = await import("@/lib/data"); (await getAreas()).forEach((a) => base.push({ url: `${site}/haus/${a.slug}` })); }
  if (!isConfigured()) return base;
  const events = await getUpcomingEvents();
  return [...base, ...events.map((e) => ({ url: `${site}/veranstaltung/${e.slug}`, lastModified: e.starts_at }))];
}
