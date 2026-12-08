import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { adminDb } from "./supabase/admin";
import { siteUrl } from "./mode";
import { dateLong, eur, time } from "./format";

/**
 * Abgleich BTT -> Mevnt (Jannis' Künstler-/Booking-CRM, eigenes Supabase-Projekt „mevnt-crm“).
 * Richtung vorerst nur von BTT nach Mevnt (Entscheidung Jannis, 08.12.2026).
 * Mevnt-Tabelle events: title, starts_at, ends_at, location_name, city, status (inquiry|planning|confirmed|done|cancelled), notes.
 * Alle weiteren BTT-Angaben landen in einem markierten Block in den Notizen; eigene Notizen in Mevnt bleiben erhalten.
 * Zugang: MEVNT_SUPABASE_URL und MEVNT_SERVICE_ROLE_KEY (Vercel-Umgebungsvariablen). Ohne sie passiert nichts.
 */

export const mevntConfigured = () => !!(process.env.MEVNT_SUPABASE_URL && process.env.MEVNT_SERVICE_ROLE_KEY);
let client: SupabaseClient | null = null;
const mevnt = () => (client ??= createClient(process.env.MEVNT_SUPABASE_URL!, process.env.MEVNT_SERVICE_ROLE_KEY!, { auth: { persistSession: false } }));

const START = "--- Bremer Tor Tickets (automatisch, bitte nicht ändern) ---";
const END = "--- Ende BTT ---";

type Ev = {
  id: string; slug: string; title: string; subtitle: string | null; description: string | null; category: string | null; status: string;
  starts_at: string; doors_at: string | null; ends_at: string | null; sales_start_at: string | null; sales_end_at: string | null;
  venue: string | null; city: string | null; address?: string | null; min_age: number | null; presale_info?: string | null; image_url: string | null;
  mevnt_event_id: string | null; series_id?: string | null;
  areas: { name: string; mevnt_location: string | null; mevnt_city: string | null; city: string | null };
  ticket_categories: { name: string; price_cents: number; capacity: number; active: boolean; early_bird_for: string | null }[];
};

export type MevntPayload = { title: string; starts_at: string; ends_at: string | null; location_name: string | null; city: string | null; status: string; block: string };

const STATUS: Record<string, string> = { draft: "planning", published: "confirmed", cancelled: "cancelled" };

export function buildPayload(e: Ev, sold: number): MevntPayload {
  const past = new Date(e.ends_at ?? e.starts_at).getTime() < Date.now();
  const cats = e.ticket_categories.filter((c) => c.active);
  const lines = [
    START,
    `Haus: ${e.areas.name}`,
    e.subtitle && `Untertitel: ${e.subtitle}`,
    e.category && `Kategorie: ${e.category}`,
    `Beginn: ${dateLong(e.starts_at)}, ${time(e.starts_at)} Uhr${e.doors_at ? ` · Einlass ${time(e.doors_at)} Uhr` : ""}${e.ends_at ? ` · Ende ${time(e.ends_at)} Uhr` : ""}`,
    e.venue && `Ort: ${e.venue}${e.address ? `, ${e.address}` : e.city ? `, ${e.city}` : ""}`,
    e.min_age && `Mindestalter: ${e.min_age}`,
    `Status im Shop: ${({ draft: "Entwurf", published: "im Verkauf", cancelled: "abgesagt" } as Record<string, string>)[e.status] ?? e.status}`,
    cats.length && `Tickets: ${cats.map((c) => `${c.name}${c.early_bird_for && !/early/i.test(c.name) ? " (Early Bird)" : ""} ${eur(c.price_cents)}${c.early_bird_for ? "" : ` (${c.capacity} Stk.)`}`).join("; ")}`,
    `Verkauft: ${sold} Tickets`,
    (e.sales_start_at || e.sales_end_at) && `Vorverkauf: ${e.sales_start_at ? `ab ${dateLong(e.sales_start_at)}` : "läuft"}${e.sales_end_at ? ` bis ${dateLong(e.sales_end_at)}` : ""}`,
    e.presale_info && `Vorverkauf & Abendkasse: ${e.presale_info.replace(/\s*\n\s*/g, " / ")}`,
    e.series_id && "Teil einer Veranstaltungsreihe",
    `Shop: ${siteUrl()}/veranstaltung/${e.slug}`,
    `Verwaltung: ${siteUrl()}/admin/veranstaltungen/${e.id}`,
    e.image_url && `Bild: ${e.image_url}`,
    e.description && `Beschreibung: ${e.description.slice(0, 1500)}`,
    END,
  ].filter(Boolean) as string[];
  return {
    title: e.title, starts_at: e.starts_at, ends_at: e.ends_at,
    location_name: e.areas.mevnt_location ?? e.venue ?? e.areas.name, city: e.areas.mevnt_city ?? e.city ?? e.areas.city,
    status: e.status === "published" && past ? "done" : STATUS[e.status] ?? "planning",
    block: lines.join("\n"),
  };
}

/** Ersetzt den BTT-Block in vorhandenen Notizen (oder hängt ihn an). */
export function mergeNotes(existing: string | null, block: string) {
  const cur = existing ?? "";
  const i = cur.indexOf(START), j = cur.indexOf(END);
  if (i >= 0 && j > i) return (cur.slice(0, i) + block + cur.slice(j + END.length)).trim();
  return cur.trim() ? `${cur.trim()}\n\n${block}` : block;
}

async function loadEvent(id: string) {
  const db = adminDb();
  const [{ data }, { count }] = await Promise.all([
    db.from("events").select("*, areas(name, mevnt_location, mevnt_city, city), ticket_categories(name, price_cents, capacity, active, early_bird_for)").eq("id", id).maybeSingle(),
    db.from("tickets").select("id", { count: "exact", head: true }).eq("event_id", id).eq("status", "valid"),
  ]);
  return data ? { e: data as Ev, sold: count ?? 0 } : null;
}

export async function previewEvent(id: string) {
  const x = await loadEvent(id);
  return x ? buildPayload(x.e, x.sold) : null;
}

/** Ein Event nach Mevnt übertragen. Erste Übertragung: vorhandenes Mevnt-Event am selben Tag und Ort wird übernommen statt doppelt angelegt. */
export async function syncEventToMevnt(id: string): Promise<{ ok: boolean; action?: "created" | "updated" | "linked"; error?: string }> {
  if (!mevntConfigured()) return { ok: false, error: "Mevnt ist nicht verbunden." };
  const db = adminDb();
  const x = await loadEvent(id);
  if (!x) return { ok: false, error: "Event nicht gefunden." };
  const p = buildPayload(x.e, x.sold);
  const m = mevnt();
  try {
    let mid = x.e.mevnt_event_id;
    let action: "created" | "updated" | "linked" = "updated";
    if (mid) {
      const { data: cur } = await m.from("events").select("id").eq("id", mid).maybeSingle();
      if (!cur) mid = null; // in Mevnt gelöscht: neu anlegen
    }
    if (!mid && p.location_name) {
      const day = new Date(p.starts_at).getTime();
      const { data: cand } = await m.from("events").select("id, title")
        .eq("location_name", p.location_name).gte("starts_at", new Date(day - 6 * 3600e3).toISOString()).lte("starts_at", new Date(day + 6 * 3600e3).toISOString());
      const { data: taken } = await db.from("events").select("mevnt_event_id").not("mevnt_event_id", "is", null);
      const used = new Set(((taken ?? []) as { mevnt_event_id: string }[]).map((t) => t.mevnt_event_id));
      const free = ((cand ?? []) as { id: string; title: string }[]).filter((c) => !used.has(c.id));
      if (free.length === 1) { mid = free[0].id; action = "linked"; }
    }
    if (mid) {
      const { data: cur } = await m.from("events").select("notes").eq("id", mid).single();
      const { error } = await m.from("events").update({
        title: p.title, starts_at: p.starts_at, ends_at: p.ends_at, location_name: p.location_name, city: p.city, status: p.status,
        notes: mergeNotes(cur?.notes ?? null, p.block), updated_at: new Date().toISOString(),
      }).eq("id", mid);
      if (error) throw new Error(error.message);
    } else {
      const { data, error } = await m.from("events").insert({
        title: p.title, starts_at: p.starts_at, ends_at: p.ends_at, location_name: p.location_name, city: p.city, status: p.status, notes: p.block,
      }).select("id").single();
      if (error || !data) throw new Error(error?.message ?? "Anlegen fehlgeschlagen");
      mid = data.id; action = "created";
    }
    await db.from("events").update({ mevnt_event_id: mid, mevnt_synced_at: new Date().toISOString(), mevnt_error: null }).eq("id", id);
    return { ok: true, action };
  } catch (err) {
    const msg = (err as Error).message.slice(0, 300);
    await db.from("events").update({ mevnt_error: msg }).eq("id", id);
    console.error("[mevnt]", id, msg);
    return { ok: false, error: msg };
  }
}

/** Alle kommenden und laufenden Events (inkl. Entwürfe) abgleichen, z. B. täglich für die Verkaufszahlen. */
export async function syncUpcomingToMevnt(areaIds?: string[]) {
  if (!mevntConfigured()) return { ok: 0, failed: 0, skipped: true };
  let q = adminDb().from("events").select("id").gte("starts_at", new Date(Date.now() - 2 * 864e5).toISOString()).order("starts_at").limit(500);
  if (areaIds) q = q.in("area_id", areaIds);
  const { data } = await q;
  let ok = 0, failed = 0;
  for (const r of (data ?? []) as { id: string }[]) (await syncEventToMevnt(r.id)).ok ? ok++ : failed++;
  return { ok, failed, skipped: false };
}
