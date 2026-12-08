import "server-only";
import { adminDb } from "./supabase/admin";

/** VIP-Lounge = VIP-Tisch mit kind 'lounge' (siehe Migration 20261208000400). */
export type Lounge = {
  id: string; area_id: string; zone_id: string; label: string; seats: number | null; description: string | null; conditions: string | null;
  images: string[]; min_spend_cents: number; deposit_cents: number; rent_cents: number; booking_mode: "online" | "request";
  active: boolean; sort: number; token: string; vip_zones?: { name: string } | null;
};

export async function areaLounges(areaIds: string[]): Promise<Lounge[]> {
  if (!areaIds.length) return [];
  const { data } = await adminDb().from("vip_tables").select("*, vip_zones(name)").eq("kind", "lounge").in("area_id", areaIds).order("sort").order("label");
  return (data ?? []) as Lounge[];
}

/** Bild-URL einer hochgeladenen Datei (öffentlich, nur Ordner lounges/). */
export const loungeImageUrl = (path: string) => `/api/bild/${path}`;
