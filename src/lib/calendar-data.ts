import "server-only";
import { adminDb } from "./supabase/admin";
import { siteUrl } from "./mode";
import type { CalEvent } from "./calendar";

const COLS = "id, slug, title, subtitle, description, starts_at, ends_at, doors_at, venue, city, address, status, areas(name, legal_entity, address)";
type Row = { id: string; slug: string; title: string; subtitle: string | null; description: string | null; starts_at: string; ends_at: string | null; doors_at: string | null; venue: string | null; city: string | null; address?: string | null; status: string; areas: { name: string; legal_entity: string | null; address: string | null } };

export const toCal = (r: Row): CalEvent => ({
  uid: `${r.id}@bremer-tor-tickets`, title: r.title, starts_at: r.starts_at, ends_at: r.ends_at, doors_at: r.doors_at,
  venue: r.venue, city: r.city, address: r.address || r.areas?.address, url: `${siteUrl()}/veranstaltung/${r.slug}`,
  description: r.subtitle ?? r.description, organizer: r.areas?.legal_entity ?? r.areas?.name, cancelled: r.status === "cancelled",
});

export async function calEventBySlug(slug: string) {
  const { data } = await adminDb().from("events").select(COLS).eq("slug", slug).neq("status", "draft").maybeSingle();
  return data ? toCal(data as unknown as Row) : null;
}

/** Alle kommenden Termine eines Hauses (oder aller Häuser) für ein Kalender-Abo. */
export async function calFeed(areaSlug: string | null) {
  const db = adminDb();
  let q = db.from("events").select(COLS + ", area_id").in("status", ["published", "cancelled"])
    .gte("starts_at", new Date(Date.now() - 7 * 864e5).toISOString()).order("starts_at").limit(300);
  let name = "Bremer Tor Tickets";
  if (areaSlug) {
    const { data: a } = await db.from("areas").select("id, name").eq("slug", areaSlug).eq("active", true).maybeSingle();
    if (!a) return null;
    q = q.eq("area_id", a.id); name = `${a.name} · Termine`;
  } else {
    const { data: as } = await db.from("areas").select("id").eq("active", true);
    q = q.in("area_id", (as ?? []).map((a) => a.id));
  }
  const { data } = await q;
  return { name, events: ((data ?? []) as unknown as Row[]).map(toCal) };
}

export const icsUrlFor = (slug: string) => `${siteUrl()}/api/kalender/${slug}`;
export const feedUrlFor = (areaSlug: string | null) => `${siteUrl()}/api/kalender/haus/${areaSlug ?? "alle"}`;
