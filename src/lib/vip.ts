import "server-only";
import { adminDb } from "./supabase/admin";
import { requireStaff, type StaffCtx } from "./staff";
import type { Area, EventRow } from "./types";

// VIP-Service: Tisch-QR-Codes, Karte je Veranstaltung, Aufträge an Betreuung und Tresen.

export type VipZone = { id: string; area_id: string; name: string; note: string | null; sort: number; active: boolean };
export type VipTable = { id: string; zone_id: string; area_id: string; label: string; seats: number | null; token: string; active: boolean; sort: number };
export type VipMenuItem = {
  id: string; event_id: string; area_id: string; category: string | null; name: string; description: string | null;
  price_cents: number; zone_ids: string[]; active: boolean; sort: number;
};
export type VipKind = "order" | "call" | "bill";
export type VipStatus = "new" | "accepted" | "done" | "cancelled";
export type VipLine = { id?: string; name: string; qty: number; price_cents: number };
export type VipRequest = {
  id: string; event_id: string; area_id: string; zone_id: string; table_id: string; kind: VipKind; items: VipLine[]; total_cents: number;
  note: string | null; status: VipStatus; created_at: string; accepted_at: string | null; accepted_name: string | null; done_at: string | null;
};
export type VipMode = "off" | "auto" | "open";

export const KIND_LABEL: Record<VipKind, string> = { order: "Bestellung", call: "Betreuer gerufen", bill: "Rechnung" };
export const MODE_LABEL: Record<VipMode, string> = { off: "aus", auto: "automatisch", open: "jetzt offen" };

/** Wer die VIP-App bedienen darf (Aufträge annehmen). Wird auf das neue Rechtemodell (vip.serve) umgestellt. */
export const requireVipServe = (): Promise<StaffCtx> => requireStaff(["admin", "manager"]);
/** Wer Ecken, Tische und Karte pflegen darf (vip.manage). */
export const requireVipManage = (): Promise<StaffCtx> => requireStaff(["admin", "manager"]);

const H = 3600e3;
/** Läuft der VIP-Service dieser Veranstaltung gerade? auto = ab 2 Std. vor Einlass bis 3 Std. nach Ende (ohne Ende: 8 Std. nach Beginn). */
export function vipOpenNow(e: Pick<EventRow, "starts_at" | "doors_at" | "ends_at" | "status"> & { vip_mode: VipMode }, now = Date.now()) {
  if (e.status !== "published" || e.vip_mode === "off") return false;
  if (e.vip_mode === "open") return true;
  const from = new Date(e.doors_at ?? e.starts_at).getTime() - 2 * H;
  const to = (e.ends_at ? new Date(e.ends_at).getTime() : new Date(e.starts_at).getTime() + 8 * H) + 3 * H;
  return now >= from && now <= to;
}

type EvLite = Pick<EventRow, "id" | "slug" | "title" | "subtitle" | "starts_at" | "doors_at" | "ends_at" | "status" | "venue" | "image_url" | "area_id"> & { vip_mode: VipMode };
const EV_COLS = "id, slug, title, subtitle, starts_at, doors_at, ends_at, status, venue, image_url, area_id, vip_mode";

/** Veranstaltung eines Hauses, deren VIP-Service gerade läuft (bei mehreren die mit dem nächsten Beginn). */
export async function currentVipEvent(areaId: string): Promise<EvLite | null> {
  const { data } = await adminDb().from("events").select(EV_COLS).eq("area_id", areaId).eq("status", "published").neq("vip_mode", "off")
    .gte("starts_at", new Date(Date.now() - 2 * 86400e3).toISOString()).order("starts_at");
  const open = ((data ?? []) as EvLite[]).filter((e) => vipOpenNow(e));
  if (!open.length) return null;
  const now = Date.now();
  return open.sort((a, b) => Math.abs(new Date(a.starts_at).getTime() - now) - Math.abs(new Date(b.starts_at).getTime() - now))[0];
}

export const validToken = (t: string) => /^[a-z0-9-]{8,64}$/i.test(t);

/** Tisch zum QR-Code mit Ecke und Haus, sonst null. */
export async function tableByToken(token: string) {
  if (!validToken(token)) return null;
  const { data } = await adminDb().from("vip_tables").select("*, vip_zones(*), areas(id, slug, name, accent, logo_url)").eq("token", token).maybeSingle();
  if (!data) return null;
  const { vip_zones: zone, areas: area, ...table } = data as VipTable & { vip_zones: VipZone; areas: Pick<Area, "id" | "slug" | "name" | "accent" | "logo_url"> };
  return { table: table as VipTable, zone, area, usable: table.active && zone.active };
}

/** Karte einer Veranstaltung für eine Ecke (aktive Einträge, leere zone_ids = alle Ecken). */
export async function menuFor(eventId: string, zoneId?: string) {
  const { data } = await adminDb().from("vip_menu_items").select("*").eq("event_id", eventId).eq("active", true).order("sort").order("name");
  return ((data ?? []) as VipMenuItem[]).filter((m) => !zoneId || !m.zone_ids?.length || m.zone_ids.includes(zoneId));
}

/** Aufträge sind nur für Veranstaltungen der eigenen Bereiche sichtbar. */
export async function staffEvent(staff: StaffCtx, eventId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(eventId)) return null;
  const { data } = await adminDb().from("events").select(EV_COLS).eq("id", eventId).maybeSingle();
  const ev = data as EvLite | null;
  if (!ev || !(staff.areaIds === null || staff.areaIds.includes(ev.area_id))) return null;
  return ev;
}

/** Vorschlag zum schnellen Start einer Karte. */
export const STARTER_MENU: { category: string; name: string; description?: string; price_cents: number }[] = [
  { category: "Champagner", name: "Moët & Chandon Brut Impérial", description: "0,75 l, im Kühler mit Gläsern", price_cents: 11900 },
  { category: "Champagner", name: "Veuve Clicquot Rosé", description: "0,75 l, im Kühler mit Gläsern", price_cents: 14900 },
  { category: "Flaschen", name: "Vodka 0,7 l", description: "mit 4 Fillern nach Wahl", price_cents: 16900 },
  { category: "Flaschen", name: "Gin 0,7 l", description: "mit 4 Tonic", price_cents: 16900 },
  { category: "Longdrinks", name: "Gin Tonic", price_cents: 1200 },
  { category: "Longdrinks", name: "Aperol Spritz", price_cents: 1000 },
  { category: "Alkoholfrei", name: "Wasser 0,75 l", description: "still oder sprudelnd", price_cents: 700 },
  { category: "Alkoholfrei", name: "Softdrink 0,33 l", price_cents: 450 },
  { category: "Extras", name: "Eiskübel nachfüllen", price_cents: 0 },
  { category: "Extras", name: "Frische Gläser", price_cents: 0 },
];
