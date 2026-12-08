"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { adminDb } from "@/lib/supabase/admin";
import { canArea, requirePerm } from "@/lib/staff";
import { centsFromInput, fromLocalInput, slugify, toLocalInput } from "@/lib/format";
import { processWaitlist, waitlistMail } from "@/lib/waitlist";
import { sendMail } from "@/lib/email";
import { ticketDesign } from "@/lib/ticketDesigns";
import { seriesDates, seriesLabel, type SeriesMode } from "@/lib/series";
import { after } from "next/server";
import { mevntConfigured, syncEventToMevnt } from "@/lib/mevnt";

/** Nach der Antwort an den Browser nach Mevnt übertragen (blockiert das Speichern nicht). */
function queueMevnt(ids: string[]) {
  if (!mevntConfigured() || !ids.length) return;
  after(async () => { for (const id of ids) await syncEventToMevnt(id).catch((e) => console.error("[mevnt]", e)); });
}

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
    ticket_design: ticketDesign(s("ticket_design")).key,
    presale_info: s("presale_info")?.slice(0, 2000) ?? null, address: s("address")?.slice(0, 200) ?? null,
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
  queueMevnt([data.id]);
  redirect(`/admin/veranstaltungen/${data.id}?neu=1`);
}

export async function saveEvent(f: FormData) {
  const id = String(f.get("id"));
  await eventGuard(id);
  const fields = eventFields(f);
  const db = adminDb();
  const { error } = await db.from("events").update(fields).eq("id", id);
  if (error) throw error;
  // Reihe: Angaben (ohne Datum/Uhrzeit) auf alle folgenden Termine übernehmen
  if (f.get("apply_series") === "on") {
    const { data: me } = await db.from("events").select("series_id, starts_at").eq("id", id).single();
    if (me?.series_id) {
      const { starts_at: _s, doors_at: _d, ends_at: _e, sales_start_at: _ss, sales_end_at: _se, ...rest } = fields; // eslint-disable-line @typescript-eslint/no-unused-vars
      const { data: upd } = await db.from("events").update(rest).eq("series_id", me.series_id).gt("starts_at", me.starts_at).neq("id", id).select("id");
      queueMevnt(((upd ?? []) as { id: string }[]).map((x) => x.id));
    }
  }
  queueMevnt([id]);
  revalidatePath(`/admin/veranstaltungen/${id}`);
  redirect(`/admin/veranstaltungen/${id}?gespeichert=1`);
}

export async function setStatus(f: FormData) {
  const id = String(f.get("id"));
  await eventGuard(id);
  const status = String(f.get("status"));
  if (!["draft", "published", "cancelled"].includes(status)) return;
  await adminDb().from("events").update({ status }).eq("id", id);
  queueMevnt([id]);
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
  await processWaitlist(eventId); // mehr Kontingent = Wartende informieren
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
  if (cats?.length) {
    // Early Bird zeigt auf die reguläre Kategorie: erst reguläre kopieren, dann Early Bird mit neuer Zuordnung
    const map = new Map<string, string>();
    for (const c of cats.filter((x) => !x.early_bird_for)) {
      const { id: oldId, ...rest } = c;
      const { data: nc } = await db.from("ticket_categories").insert({ ...rest, event_id: n.id }).select("id").single();
      if (nc) map.set(oldId, nc.id);
    }
    const ebs = cats.filter((x) => x.early_bird_for && map.has(x.early_bird_for));
    if (ebs.length) await db.from("ticket_categories").insert(ebs.map(({ id: _x, ...c }) => ({ ...c, event_id: n.id, early_bird_for: map.get(c.early_bird_for)! }))); // eslint-disable-line @typescript-eslint/no-unused-vars
  }
  redirect(`/admin/veranstaltungen/${n.id}`);
}

// ---------------------------------------------------------------------------
// Early Bird: eigene Kategorie mit Vorteilspreis, zählt ins Kontingent der regulären Kategorie.
// Zeitbasiert (bis Datum), mengenbasiert (die ersten n Tickets) oder beides – was zuerst eintritt.
// ---------------------------------------------------------------------------
export async function saveEarlyBird(f: FormData) {
  const eventId = String(f.get("event_id"));
  await eventGuard(eventId);
  const db = adminDb();
  const { data: reg } = await db.from("ticket_categories").select("*").eq("id", String(f.get("regular_id"))).eq("event_id", eventId).single();
  if (!reg) return;
  const price = centsFromInput(f.get("price"));
  const until = fromLocalInput(String(f.get("until") ?? "").trim() || null);
  const quota = Number(String(f.get("quota") ?? "").trim()) || null;
  if (!Number.isFinite(price) || (!until && !quota)) redirect(`/admin/veranstaltungen/${eventId}?eb=fehlt#early-bird`);
  const row = {
    event_id: eventId, early_bird_for: reg.id, name: "Early Bird", description: String(f.get("description") ?? "").trim() || null,
    price_cents: price, capacity: quota ?? reg.capacity, sale_ends_at: until, sort: reg.sort, active: f.get("active") === "on",
  };
  const id = String(f.get("id") ?? "");
  if (id) await db.from("ticket_categories").update(row).eq("id", id).eq("event_id", eventId);
  else await db.from("ticket_categories").insert({ ...row, active: true });
  revalidatePath(`/admin/veranstaltungen/${eventId}`);
  redirect(`/admin/veranstaltungen/${eventId}?gespeichert=1#early-bird`);
}

export async function deleteEarlyBird(f: FormData) {
  const eventId = String(f.get("event_id"));
  await eventGuard(eventId);
  const db = adminDb();
  const id = String(f.get("id"));
  const { count } = await db.from("order_items").select("id", { count: "exact", head: true }).eq("category_id", id);
  // Mit Verkäufen nur beenden (Tickets und Auswertung bleiben), sonst löschen
  if (count) await db.from("ticket_categories").update({ active: false, sale_ends_at: new Date().toISOString() }).eq("id", id).eq("event_id", eventId);
  else await db.from("ticket_categories").delete().eq("id", id).eq("event_id", eventId).not("early_bird_for", "is", null);
  revalidatePath(`/admin/veranstaltungen/${eventId}`);
}

// ---------------------------------------------------------------------------
// Warteliste
// ---------------------------------------------------------------------------
export async function waitlistRun(f: FormData) {
  const eventId = String(f.get("event_id"));
  await eventGuard(eventId);
  const n = await processWaitlist(eventId);
  revalidatePath(`/admin/veranstaltungen/${eventId}`);
  redirect(`/admin/veranstaltungen/${eventId}?warteliste=${n}#warteliste`);
}

export async function waitlistSet(f: FormData) {
  const eventId = String(f.get("event_id"));
  await eventGuard(eventId);
  const id = String(f.get("id"));
  const action = String(f.get("do"));
  const db = adminDb();
  if (action === "remove") await db.from("waitlist").update({ status: "cancelled" }).eq("id", id).eq("event_id", eventId);
  if (action === "notify") {
    // Von Hand benachrichtigen (z. B. Kontingent bewusst für diese Person freigegeben)
    const { data: w } = await db.from("waitlist").select("*, events(title, slug, starts_at)").eq("id", id).eq("event_id", eventId).single();
    if (w) {
      const cat = w.category_id ? (await db.from("ticket_categories").select("name").eq("id", w.category_id).single()).data?.name ?? null : null;
      const m = waitlistMail({ id: w.id, email: w.email, name: w.name, quantity: w.quantity, token: w.token, event_title: w.events.title, event_slug: w.events.slug, starts_at: w.events.starts_at, category: cat });
      await sendMail(w.email, m.subject, m.html);
      await db.from("waitlist").update({ status: "notified", notified_at: new Date().toISOString(), notify_count: (w.notify_count ?? 0) + 1 }).eq("id", id);
    }
  }
  revalidatePath(`/admin/veranstaltungen/${eventId}`);
}

// ---------------------------------------------------------------------------
// Wiederholen: aus einem Event eine Reihe machen (jede Woche, alle 2 Wochen, monatlich, einzelne Daten).
// Jeder Termin wird ein eigenes Event mit Kategorien, Early Bird (Datum verschoben) und Lounge-Zuordnung.
// ---------------------------------------------------------------------------
export async function repeatEvent(f: FormData) {
  const id = String(f.get("id"));
  await eventGuard(id);
  const db = adminDb();
  const { data: e } = await db.from("events").select("*").eq("id", id).single();
  const mode = String(f.get("mode")) as SeriesMode;
  if (!["weekly", "biweekly", "monthly_nth", "monthly_day", "dates"].includes(mode)) return;
  const until = String(f.get("until") ?? "").slice(0, 10) || null;
  const list = String(f.get("dates") ?? "").split(/[\s,;]+/).filter(Boolean).slice(0, 100);
  const dates = seriesDates(e.starts_at, mode, until, list);
  if (!dates.length) redirect(`/admin/veranstaltungen/${id}?serie=leer#wiederholen`);
  const publish = f.get("publish") === "on";

  let seriesId: string = e.series_id;
  if (!seriesId) {
    const { data: s } = await db.from("event_series").insert({ area_id: e.area_id, label: seriesLabel(e.starts_at, mode), rule: { mode, until, base: e.starts_at } }).select("id").single();
    seriesId = s!.id;
    await db.from("events").update({ series_id: seriesId }).eq("id", id);
  }
  const [{ data: cats }, { data: offers }, { data: existing }] = await Promise.all([
    db.from("ticket_categories").select("*").eq("event_id", id),
    db.from("event_table_offers").select("*").eq("event_id", id),
    db.from("events").select("starts_at").eq("series_id", seriesId),
  ]);
  const taken = new Set(((existing ?? []) as { starts_at: string }[]).map((x) => toLocalInput(x.starts_at).slice(0, 10)));
  const localTime = toLocalInput(e.starts_at).slice(11, 16);
  const baseMs = new Date(e.starts_at).getTime();
  const rel = (iso: string | null) => (iso ? new Date(iso).getTime() - baseMs : null);
  const at = (startMs: number, off: number | null) => (off === null ? null : new Date(startMs + off).toISOString());
  const offs = { doors_at: rel(e.doors_at), ends_at: rel(e.ends_at), sales_end_at: rel(e.sales_end_at) };
  const { id: _i, created_at: _c, updated_at: _u, ticket_seq: _s, gallery_published: _g, gallery_published_at: _ga, gallery_cover_id: _gc, slug: _sl, ...rest } = e; // eslint-disable-line @typescript-eslint/no-unused-vars
  let made = 0;
  const createdIds: string[] = [];
  for (const d of dates) {
    if (taken.has(d)) continue;
    const start = fromLocalInput(`${d}T${localTime}`)!;
    const startMs = new Date(start).getTime();
    const shift = startMs - baseMs;
    let slug = `${slugify(e.title)}-${d}`;
    const { data: clash } = await db.from("events").select("id").eq("slug", slug).maybeSingle();
    if (clash) slug = `${slug}-${Date.now().toString(36).slice(-4)}`;
    const { data: n, error } = await db.from("events").insert({
      ...rest, slug, series_id: seriesId, status: publish ? "published" : "draft", starts_at: start,
      doors_at: at(startMs, offs.doors_at), ends_at: at(startMs, offs.ends_at), sales_end_at: at(startMs, offs.sales_end_at),
    }).select("id").single();
    if (error || !n) continue;
    made++; createdIds.push(n.id);
    const map = new Map<string, string>();
    for (const c of ((cats ?? []) as { id: string; early_bird_for: string | null }[]).filter((x) => !x.early_bird_for)) {
      const { id: oldId, ...cr } = c;
      const { data: nc } = await db.from("ticket_categories").insert({ ...cr, event_id: n.id }).select("id").single();
      if (nc) map.set(oldId, nc.id);
    }
    for (const c of ((cats ?? []) as { id: string; early_bird_for: string | null; sale_ends_at?: string | null; sale_starts_at?: string | null }[]).filter((x) => x.early_bird_for && map.has(x.early_bird_for))) {
      const { id: _x, ...cr } = c; // eslint-disable-line @typescript-eslint/no-unused-vars
      const mv = (iso?: string | null) => (iso ? new Date(new Date(iso).getTime() + shift).toISOString() : iso ?? null);
      await db.from("ticket_categories").insert({ ...cr, event_id: n.id, early_bird_for: map.get(c.early_bird_for!)!, sale_ends_at: mv(c.sale_ends_at), sale_starts_at: mv(c.sale_starts_at) });
    }
    if (offers?.length) await db.from("event_table_offers").insert((offers as Record<string, unknown>[]).map((o) => ({ ...o, event_id: n.id })));
  }
  queueMevnt(createdIds);
  revalidatePath("/admin/veranstaltungen");
  redirect(`/admin/veranstaltungen/${id}?serie=${made}#wiederholen`);
}

/** Termin aus der Reihe lösen (bleibt als einzelnes Event bestehen). */
export async function leaveSeries(f: FormData) {
  const id = String(f.get("id"));
  await eventGuard(id);
  await adminDb().from("events").update({ series_id: null }).eq("id", id);
  redirect(`/admin/veranstaltungen/${id}#wiederholen`);
}
