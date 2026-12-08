"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { adminDb } from "@/lib/supabase/admin";
import { canArea, requirePerm } from "@/lib/staff";
import { centsFromInput } from "@/lib/format";

const s = (f: FormData, k: string, max = 2000) => String(f.get(k) ?? "").trim().slice(0, max);
const uuid = (v: string) => /^[0-9a-f-]{36}$/i.test(v);

/** Lounge anlegen/ändern. Ohne gewählte Ecke bekommt die Lounge eine eigene Ecke (für Tisch-QR und VIP-Service). */
export async function saveLounge(f: FormData) {
  const staff = await requirePerm("tables");
  const db = adminDb();
  const id = s(f, "id", 40);
  const area_id = s(f, "area_id", 40);
  if (!uuid(area_id) || !canArea(staff, area_id)) throw new Error("Keine Berechtigung für dieses Haus.");
  const label = s(f, "label", 80);
  const back = s(f, "back", 200) || "/admin/lounges";
  if (!label) redirect(`${back}${back.includes("?") ? "&" : "?"}fehler=name`);
  let zone_id = s(f, "zone_id", 40);
  if (!uuid(zone_id)) {
    const { data: z } = await db.from("vip_zones").insert({ area_id, name: label, note: "VIP-Lounge" }).select("id").single();
    zone_id = z!.id;
  }
  const images = s(f, "images", 8000).split("\n").map((x) => x.trim()).filter((x) => /^(https?:\/\/|\/api\/bild\/)\S+$/.test(x)).slice(0, 12);
  const row = {
    area_id, zone_id, label, kind: "lounge", seats: Number(s(f, "seats", 6)) || null,
    description: s(f, "description") || null, conditions: s(f, "conditions") || null, images,
    min_spend_cents: centsFromInput(f.get("min_spend")) || 0, rent_cents: centsFromInput(f.get("rent")) || 0, deposit_cents: centsFromInput(f.get("deposit")) || 0,
    booking_mode: s(f, "booking_mode", 10) === "request" ? "request" : "online", active: f.get("active") === "on", bookable: false,
    sort: Number(s(f, "sort", 6)) || 0,
  };
  if (uuid(id)) {
    const { data: cur } = await db.from("vip_tables").select("area_id").eq("id", id).eq("kind", "lounge").maybeSingle();
    if (!cur || !canArea(staff, cur.area_id)) throw new Error("Keine Berechtigung.");
    await db.from("vip_tables").update(row).eq("id", id);
  } else {
    await db.from("vip_tables").insert(row);
  }
  revalidatePath("/admin/lounges");
  redirect(`${back}${back.includes("?") ? "&" : "?"}ok=1`);
}

/** Lounge bei einer Veranstaltung anbieten, Preise/Buchungsart für dieses Event abweichend (leer = Standard der Lounge). */
export async function saveEventLounge(f: FormData) {
  const staff = await requirePerm("tables");
  const db = adminDb();
  const event_id = s(f, "event_id", 40), table_id = s(f, "table_id", 40);
  if (!uuid(event_id) || !uuid(table_id)) return;
  const { data: ev } = await db.from("events").select("area_id").eq("id", event_id).single();
  if (!ev || !canArea(staff, ev.area_id)) throw new Error("Keine Berechtigung.");
  const opt = (k: string) => { if (!s(f, k, 20)) return null; const v = centsFromInput(f.get(k)); return Number.isFinite(v) && v >= 0 ? v : null; };
  const { data: lounge } = await db.from("vip_tables").select("min_spend_cents, deposit_cents").eq("id", table_id).single();
  const row = {
    event_id, table_id, active: f.get("active") === "on",
    min_spend_cents: opt("min_spend") ?? lounge?.min_spend_cents ?? 0, deposit_cents: opt("deposit") ?? lounge?.deposit_cents ?? 0,
    rent_cents: opt("rent"), booking_mode: ["online", "request"].includes(s(f, "booking_mode", 10)) ? s(f, "booking_mode", 10) : null,
  };
  const { data: has } = await db.from("event_table_offers").select("event_id").eq("event_id", event_id).eq("table_id", table_id).maybeSingle();
  if (has) await db.from("event_table_offers").update(row).eq("event_id", event_id).eq("table_id", table_id);
  else await db.from("event_table_offers").insert(row);
  revalidatePath(`/admin/veranstaltungen/${event_id}`);
  redirect(`/admin/veranstaltungen/${event_id}?lounge=ok#lounges`);
}
