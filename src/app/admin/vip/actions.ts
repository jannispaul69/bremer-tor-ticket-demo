"use server";
import { revalidatePath } from "next/cache";
import { randomBytes } from "node:crypto";
import { adminDb } from "@/lib/supabase/admin";
import { canArea } from "@/lib/staff";
import { centsFromInput } from "@/lib/format";
import { requireVipManage, STARTER_MENU, type VipMode } from "@/lib/vip";

const s = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);
const uuid = (v: string) => /^[0-9a-f-]{36}$/i.test(v);
const done = (eventId?: string) => { revalidatePath("/admin/vip"); if (eventId) revalidatePath(`/admin/vip/${eventId}`); };

async function areaGuard(areaId: string) {
  const staff = await requireVipManage();
  if (!uuid(areaId) || !canArea(staff, areaId)) throw new Error("Keine Berechtigung.");
  return staff;
}
async function zoneGuard(zoneId: string) {
  await requireVipManage();
  const { data } = await adminDb().from("vip_zones").select("id, area_id").eq("id", zoneId).single();
  if (!data) throw new Error("Ecke nicht gefunden.");
  await areaGuard(data.area_id);
  return data as { id: string; area_id: string };
}
async function eventGuard(eventId: string) {
  await requireVipManage();
  if (!uuid(eventId)) throw new Error("Ungültig.");
  const { data } = await adminDb().from("events").select("id, area_id").eq("id", eventId).single();
  if (!data) throw new Error("Veranstaltung nicht gefunden.");
  await areaGuard(data.area_id);
  return data as { id: string; area_id: string };
}

// ---- Ecken und Tische (fest je Haus) ----
export async function saveZone(f: FormData) {
  const id = s(f, "id");
  const name = s(f, "name", 80);
  if (!name) return;
  const row = { name, note: s(f, "note", 200) || null, sort: Number(f.get("sort")) || 0 };
  if (id) {
    await zoneGuard(id);
    await adminDb().from("vip_zones").update({ ...row, active: f.get("active") === "on" }).eq("id", id);
  } else {
    const areaId = s(f, "area_id");
    await areaGuard(areaId);
    await adminDb().from("vip_zones").insert({ ...row, area_id: areaId });
  }
  done();
}

/** Mehrere Tische auf einmal: "Tisch" 1 bis 8 */
export async function addTables(f: FormData) {
  const z = await zoneGuard(s(f, "zone_id"));
  const prefix = s(f, "prefix", 40) || "Tisch";
  const from = Math.max(0, Math.floor(Number(f.get("from")) || 1));
  const to = Math.min(from + 49, Math.max(from, Math.floor(Number(f.get("to")) || from)));
  const seats = Number(f.get("seats")) || null;
  const rows = [];
  for (let n = from; n <= to; n++) rows.push({ zone_id: z.id, area_id: z.area_id, label: `${prefix} ${n}`.trim(), seats, sort: n, token: randomBytes(10).toString("hex") });
  await adminDb().from("vip_tables").insert(rows);
  done();
}

export async function saveTable(f: FormData) {
  const id = s(f, "id");
  const { data } = await adminDb().from("vip_tables").select("id, area_id").eq("id", id).single();
  if (!data) return;
  await areaGuard(data.area_id);
  const label = s(f, "label", 40);
  if (!label) return;
  await adminDb().from("vip_tables").update({ label, seats: Number(f.get("seats")) || null, active: f.get("active") === "on" }).eq("id", id);
  done();
}

/** Neuer Code für einen Tisch, z. B. wenn ein Aufkleber geklaut wurde. Der alte Aufkleber funktioniert danach nicht mehr. */
export async function newTableToken(f: FormData) {
  const id = s(f, "id");
  const { data } = await adminDb().from("vip_tables").select("id, area_id").eq("id", id).single();
  if (!data) return;
  await areaGuard(data.area_id);
  await adminDb().from("vip_tables").update({ token: randomBytes(10).toString("hex") }).eq("id", id);
  done();
}

// ---- Je Veranstaltung: Service an/aus und Karte ----
export async function setVipMode(f: FormData) {
  const ev = await eventGuard(s(f, "event_id"));
  const mode = s(f, "mode") as VipMode;
  if (!["off", "auto", "open"].includes(mode)) return;
  await adminDb().from("events").update({ vip_mode: mode }).eq("id", ev.id);
  done(ev.id);
}

export async function saveMenuItem(f: FormData) {
  const ev = await eventGuard(s(f, "event_id"));
  const name = s(f, "name", 120);
  const price = centsFromInput(f.get("price"));
  if (!name || !Number.isFinite(price) || price < 0) return;
  const { data: zones } = await adminDb().from("vip_zones").select("id").eq("area_id", ev.area_id);
  const ok = new Set((zones ?? []).map((z) => z.id));
  const row = {
    category: s(f, "category", 60) || null, name, description: s(f, "description", 200) || null, price_cents: price,
    zone_ids: f.getAll("zone_ids").map(String).filter((z) => ok.has(z)), sort: Number(f.get("sort")) || 0,
  };
  const id = s(f, "id");
  if (id) await adminDb().from("vip_menu_items").update({ ...row, active: f.get("active") === "on" }).eq("id", id).eq("event_id", ev.id);
  else await adminDb().from("vip_menu_items").insert({ ...row, event_id: ev.id, area_id: ev.area_id });
  done(ev.id);
}

export async function deleteMenuItem(f: FormData) {
  const ev = await eventGuard(s(f, "event_id"));
  await adminDb().from("vip_menu_items").delete().eq("id", s(f, "id")).eq("event_id", ev.id);
  done(ev.id);
}

/** Karte einer anderen Veranstaltung übernehmen (hängt an, ersetzt nichts). Ecken-Zuordnung nur im selben Haus. */
export async function copyMenu(f: FormData) {
  const ev = await eventGuard(s(f, "event_id"));
  const src = await eventGuard(s(f, "from_event_id"));
  const { data } = await adminDb().from("vip_menu_items").select("*").eq("event_id", src.id).order("sort");
  const rows = (data ?? []).map((m) => ({
    event_id: ev.id, area_id: ev.area_id, category: m.category, name: m.name, description: m.description, price_cents: m.price_cents,
    zone_ids: src.area_id === ev.area_id ? m.zone_ids : [], active: m.active, sort: m.sort,
  }));
  if (rows.length) await adminDb().from("vip_menu_items").insert(rows);
  done(ev.id);
}

export async function starterMenu(f: FormData) {
  const ev = await eventGuard(s(f, "event_id"));
  await adminDb().from("vip_menu_items").insert(STARTER_MENU.map((m, i) => ({
    event_id: ev.id, area_id: ev.area_id, category: m.category, name: m.name, description: m.description ?? null, price_cents: m.price_cents, sort: (i + 1) * 10,
  })));
  done(ev.id);
}
