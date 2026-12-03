"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { adminDb } from "@/lib/supabase/admin";
import { canArea, requirePerm } from "@/lib/staff";
import { centsFromInput, fromLocalInput, slugify } from "@/lib/format";

async function eventGuard(eventId: string) {
  const staff = await requirePerm("events");
  const { data } = await adminDb().from("events").select("id, area_id").eq("id", eventId).single();
  if (!data || !canArea(staff, data.area_id)) throw new Error("Keine Berechtigung für diesen Bereich.");
  return data;
}

function eventFields(f: FormData) {
  const s = (k: string) => String(f.get(k) ?? "").trim() || null;
  return {
    title: s("title")!, subtitle: s("subtitle"), description: s("description"), category: s("category"), image_url: s("image_url"),
    venue: s("venue"), city: s("city"), starts_at: fromLocalInput(s("starts_at"))!, doors_at: fromLocalInput(s("doors_at")),
    ends_at: fromLocalInput(s("ends_at")), sales_start_at: fromLocalInput(s("sales_start_at")), sales_end_at: fromLocalInput(s("sales_end_at")),
    min_age: Number(s("min_age")) || null, max_per_order: Number(s("max_per_order")) || 10,
    remind_hours: Math.min(168, Math.max(0, Number(s("remind_hours") ?? 24) || 0)),
  };
}

export async function createEvent(f: FormData) {
  const staff = await requirePerm("events");
  const areaId = String(f.get("area_id"));
  if (!canArea(staff, areaId)) throw new Error("Keine Berechtigung für diesen Bereich.");
  const fields = eventFields(f);
  if (!fields.title || !fields.starts_at) redirect("/admin/veranstaltungen/neu?fehler=1");
  const slug = `${slugify(fields.title)}-${fields.starts_at.slice(0, 10)}`;
  const db = adminDb();
  const { data, error } = await db.from("events").insert({ ...fields, area_id: areaId, slug, status: "draft" }).select("id").single();
  if (error) throw error;
  // Startkategorie, damit direkt verkauft werden kann
  await db.from("ticket_categories").insert({ event_id: data.id, name: "Ticket", price_cents: centsFromInput(f.get("price")) || 0, capacity: Number(f.get("capacity")) || 100, sort: 1 });
  redirect(`/admin/veranstaltungen/${data.id}?neu=1`);
}

export async function saveEvent(f: FormData) {
  const id = String(f.get("id"));
  await eventGuard(id);
  const { error } = await adminDb().from("events").update(eventFields(f)).eq("id", id);
  if (error) throw error;
  revalidatePath(`/admin/veranstaltungen/${id}`);
  redirect(`/admin/veranstaltungen/${id}?gespeichert=1`);
}

export async function setStatus(f: FormData) {
  const id = String(f.get("id"));
  await eventGuard(id);
  const status = String(f.get("status"));
  if (!["draft", "published", "cancelled"].includes(status)) return;
  await adminDb().from("events").update({ status }).eq("id", id);
  revalidatePath(`/admin/veranstaltungen/${id}`);
}

export async function upsertCategory(f: FormData) {
  const eventId = String(f.get("event_id"));
  await eventGuard(eventId);
  const row = {
    event_id: eventId, name: String(f.get("name") ?? "").trim(), description: String(f.get("description") ?? "").trim() || null,
    price_cents: centsFromInput(f.get("price")), capacity: Number(f.get("capacity")), sort: Number(f.get("sort")) || 0,
    active: f.get("active") === "on",
  };
  if (!row.name || !Number.isFinite(row.price_cents) || !Number.isFinite(row.capacity)) return;
  const id = String(f.get("id") ?? "");
  const db = adminDb();
  if (id) await db.from("ticket_categories").update(row).eq("id", id).eq("event_id", eventId);
  else await db.from("ticket_categories").insert({ ...row, active: true });
  revalidatePath(`/admin/veranstaltungen/${eventId}`);
}

export async function upsertPackage(f: FormData) {
  const eventId = String(f.get("event_id"));
  await eventGuard(eventId);
  const row = {
    event_id: eventId, category_id: String(f.get("category_id")), name: String(f.get("name") ?? "").trim(),
    description: String(f.get("description") ?? "").trim() || null, price_cents: centsFromInput(f.get("price")),
    ticket_count: Number(f.get("ticket_count")) || 1, included_addon_ids: f.getAll("addon_ids").map(String),
    active: f.get("active") === "on",
  };
  if (!row.name || !Number.isFinite(row.price_cents)) return;
  const id = String(f.get("id") ?? "");
  const db = adminDb();
  if (id) await db.from("packages").update(row).eq("id", id).eq("event_id", eventId);
  else await db.from("packages").insert({ ...row, active: true });
  revalidatePath(`/admin/veranstaltungen/${eventId}`);
}

export async function duplicateEvent(f: FormData) {
  const id = String(f.get("id"));
  await eventGuard(id);
  const db = adminDb();
  const { data: e } = await db.from("events").select("*").eq("id", id).single();
  const { data: cats } = await db.from("ticket_categories").select("*").eq("event_id", id);
  const { id: _i, created_at: _c, updated_at: _u, ticket_seq: _s, gallery_published: _g, gallery_published_at: _ga, gallery_cover_id: _gc, ...rest } = e; // eslint-disable-line @typescript-eslint/no-unused-vars
  const { data: n, error } = await db.from("events").insert({ ...rest, slug: `${e.slug}-kopie-${Date.now().toString(36)}`, title: `${e.title} (Kopie)`, status: "draft" }).select("id").single();
  if (error) throw error;
  if (cats?.length) await db.from("ticket_categories").insert(cats.map(({ id: _x, ...c }) => ({ ...c, event_id: n.id }))); // eslint-disable-line @typescript-eslint/no-unused-vars
  redirect(`/admin/veranstaltungen/${n.id}`);
}
