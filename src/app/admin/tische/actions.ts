"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { adminDb } from "@/lib/supabase/admin";
import { canArea, requirePerm } from "@/lib/staff";
import { centsFromInput } from "@/lib/format";

const uuid = (v: string) => /^[0-9a-f-]{36}$/i.test(v);
const str = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);

async function eventGuard(eventId: string, perm: "tables" | "vip.manage") {
  const staff = await requirePerm(perm);
  if (!uuid(eventId)) throw new Error("Ungültig.");
  const { data } = await adminDb().from("events").select("id, area_id").eq("id", eventId).single();
  if (!data || !canArea(staff, data.area_id)) throw new Error("Keine Berechtigung für diesen Bereich.");
  return data as { id: string; area_id: string };
}
const back = (eventId: string, msg?: string) => {
  revalidatePath("/admin/tische");
  redirect(`/admin/tische?event=${eventId}${msg ? `&ok=${msg}` : ""}`);
};

/** Online-Reservierung für die Veranstaltung an/aus */
export async function setTableBooking(f: FormData) {
  const ev = await eventGuard(str(f, "event_id"), "vip.manage");
  await adminDb().from("events").update({ table_booking: f.get("on") === "1" }).eq("id", ev.id);
  back(ev.id);
}

/** Mindestverzehr, Anzahlung und Online-Buchbarkeit je Tisch für diese Veranstaltung (optional als Standard für das Haus) */
export async function saveOffers(f: FormData) {
  const ev = await eventGuard(str(f, "event_id"), "vip.manage");
  const db = adminDb();
  const ids = f.getAll("table_id").map(String).filter(uuid);
  const { data: tables } = await db.from("vip_tables").select("id").eq("area_id", ev.area_id).in("id", ids);
  const ok = new Set((tables ?? []).map((t) => t.id));
  const asDefault = f.get("as_default") === "on";
  for (const id of ids.filter((x) => ok.has(x))) {
    const row = {
      min_spend_cents: Math.max(centsFromInput(f.get(`min_${id}`)) || 0, 0),
      deposit_cents: Math.max(centsFromInput(f.get(`dep_${id}`)) || 0, 0),
      active: f.get(`on_${id}`) === "on",
    };
    await db.from("event_table_offers").upsert({ event_id: ev.id, table_id: id, ...row }, { onConflict: "event_id,table_id" });
    if (asDefault) await db.from("vip_tables").update({ min_spend_cents: row.min_spend_cents, deposit_cents: row.deposit_cents, bookable: row.active }).eq("id", id);
  }
  back(ev.id, "preise");
}

/** Gleiche Werte für alle Tische einer Ecke setzen */
export async function fillZone(f: FormData) {
  const ev = await eventGuard(str(f, "event_id"), "vip.manage");
  const db = adminDb();
  const { data: tables } = await db.from("vip_tables").select("id").eq("area_id", ev.area_id).eq("zone_id", str(f, "zone_id"));
  const min = Math.max(centsFromInput(f.get("min")) || 0, 0), dep = Math.max(centsFromInput(f.get("dep")) || 0, 0);
  for (const t of tables ?? []) await db.from("event_table_offers").upsert({ event_id: ev.id, table_id: t.id, min_spend_cents: min, deposit_cents: dep, active: true }, { onConflict: "event_id,table_id" });
  back(ev.id, "preise");
}

/** Reservierung von Hand (Telefon, E-Mail, Stammgast) – ohne Online-Zahlung */
export async function addManual(f: FormData) {
  const ev = await eventGuard(str(f, "event_id"), "tables");
  const db = adminDb();
  const tableId = str(f, "table_id");
  const { data: t } = await db.from("vip_tables").select("id, area_id, min_spend_cents, deposit_cents").eq("id", tableId).eq("area_id", ev.area_id).single();
  if (!t) throw new Error("Tisch nicht gefunden.");
  const { data: taken } = await db.rpc("table_taken", { p_event_id: ev.id, p_table_id: t.id });
  if (taken) back(ev.id, "belegt");
  const { data: offer } = await db.from("event_table_offers").select("min_spend_cents").eq("event_id", ev.id).eq("table_id", t.id).maybeSingle();
  const min = str(f, "min") ? centsFromInput(f.get("min")) : offer?.min_spend_cents ?? t.min_spend_cents;
  await db.from("table_reservations").insert({
    event_id: ev.id, area_id: ev.area_id, table_id: t.id, name: str(f, "name", 120) || "Gast", phone: str(f, "phone", 40) || null,
    email: str(f, "email", 200) || null, guests: Math.min(Math.max(Number(f.get("guests")) || 2, 1), 100), note: str(f, "note", 500) || null,
    min_spend_cents: Number.isFinite(min) ? min : 0, deposit_cents: 0, status: "confirmed", source: "manual",
    internal_note: str(f, "internal_note", 500) || null, confirmed_at: new Date().toISOString(),
  });
  back(ev.id, "eingetragen");
}

/** Status: Gäste angekommen, zurücksetzen oder stornieren */
export async function setReservation(f: FormData) {
  const ev = await eventGuard(str(f, "event_id"), "tables");
  const id = str(f, "id");
  const to = str(f, "to");
  const now = new Date().toISOString();
  const patch = to === "arrived" ? { status: "arrived", arrived_at: now }
    : to === "confirmed" ? { status: "confirmed", arrived_at: null }
    : to === "cancelled" ? { status: "cancelled", cancelled_at: now } : null;
  if (!patch || !uuid(id)) return;
  await adminDb().from("table_reservations").update(patch).eq("id", id).eq("event_id", ev.id);
  back(ev.id);
}
