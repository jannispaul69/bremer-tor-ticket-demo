import "server-only";
import { adminDb } from "./supabase/admin";
import type { Addon, Area, Category, CategoryOffer, EventRow, Package } from "./types";

export const isConfigured = () => true; // ohne Supabase läuft der Testmodus (lib/mode.ts)

export async function getAreas(): Promise<Area[]> {
  const { data, error } = await adminDb().from("areas").select("*").eq("active", true).order("sort");
  if (error) throw error;
  return data as Area[];
}

export async function getUpcomingEvents(areaSlug?: string) {
  const db = adminDb();
  let q = db.from("events").select("*, areas!inner(slug,name,accent,hero_image_url), ticket_categories(price_cents,active,sale_starts_at,sale_ends_at)")
    .eq("status", "published").eq("areas.active", true).gte("starts_at", new Date(Date.now() - 6 * 3600e3).toISOString()).order("starts_at");
  if (areaSlug) q = q.eq("areas.slug", areaSlug);
  const { data, error } = await q;
  if (error) throw error;
  return (data as (EventRow & { areas: Pick<Area, "slug" | "name" | "accent" | "hero_image_url">; ticket_categories: { price_cents: number; active: boolean; sale_starts_at: string | null; sale_ends_at: string | null }[] })[])
    .map((e) => ({ ...e, free_entry: e.ticket_categories.length === 0, from_cents: Math.min(...e.ticket_categories.filter((c) => c.active && !(c.sale_ends_at && new Date(c.sale_ends_at).getTime() <= Date.now())).map((c) => c.price_cents), Infinity) }));
}

export async function getEventPage(slug: string) {
  const db = adminDb();
  const { data: ev } = await db.from("events").select("*").eq("slug", slug).neq("status", "draft").maybeSingle();
  if (!ev) return null;
  const event = ev as EventRow;
  const { data: areaActive } = await db.from("areas").select("active").eq("id", event.area_id).single();
  if (!areaActive?.active) return null;
  const [area, cats, addons, pkgs, avail] = await Promise.all([
    db.from("areas").select("*").eq("id", event.area_id).single(),
    db.from("ticket_categories").select("*").eq("event_id", event.id).eq("active", true).order("sort"),
    db.from("addons").select("*").eq("area_id", event.area_id).eq("active", true).or(`event_id.is.null,event_id.eq.${event.id}`).order("sort"),
    db.from("packages").select("*").eq("event_id", event.id).eq("active", true).order("sort"),
    db.rpc("category_offer", { p_event_id: event.id }),
  ]);
  const offers = Object.fromEntries(((avail.data ?? []) as CategoryOffer[]).map((a) => [a.category_id, a]));
  const availability = Object.fromEntries(Object.values(offers).map((a) => [a.category_id, a.available]));
  const now = Date.now();
  const salesOpen = event.status === "published"
    && (!event.sales_start_at || new Date(event.sales_start_at).getTime() <= now)
    && new Date(event.sales_end_at ?? event.ends_at ?? new Date(new Date(event.starts_at).getTime() + 6 * 3600e3)).getTime() > now;
  return {
    event, area: area.data as Area, categories: (cats.data ?? []) as Category[], addons: (addons.data ?? []) as Addon[],
    packages: (pkgs.data ?? []) as Package[], availability, offers, salesOpen,
  };
}

export async function getAreaBySlug(slug: string): Promise<Area | null> {
  const { data } = await adminDb().from("areas").select("*").eq("slug", slug).eq("active", true).maybeSingle();
  return (data as Area) ?? null;
}
