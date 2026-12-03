"use server";
import { revalidatePath } from "next/cache";
import { adminDb } from "@/lib/supabase/admin";
import { canArea, requirePerm } from "@/lib/staff";
import { removeFiles } from "@/lib/gallery";
import { fromLocalInput } from "@/lib/format";

async function eventGuard(eventId: string) {
  const staff = await requirePerm("gallery");
  const { data } = await adminDb().from("events").select("id, area_id, slug, starts_at").eq("id", eventId).single();
  if (!data || !canArea(staff, data.area_id)) throw new Error("Keine Berechtigung.");
  return { staff, ev: data };
}
const done = (id: string) => { revalidatePath(`/admin/galerie/${id}`); revalidatePath("/admin/galerie"); revalidatePath("/galerie"); };

/** Neuer Fotografen-Zugang (geheimer Upload-Link) für eine Veranstaltung. */
export async function createAccess(f: FormData) {
  const { staff, ev } = await eventGuard(String(f.get("event_id")));
  const name = String(f.get("name") ?? "").trim().slice(0, 80);
  if (!name) return;
  const until = String(f.get("expires") ?? "");
  await adminDb().from("gallery_access").insert({
    event_id: ev.id, area_id: ev.area_id, name, email: String(f.get("email") ?? "").trim() || null,
    expires_at: until ? fromLocalInput(`${until}T23:59`) : null, created_by: staff.userId,
  });
  done(ev.id);
}

export async function setAccessActive(f: FormData) {
  const { ev } = await eventGuard(String(f.get("event_id")));
  await adminDb().from("gallery_access").update({ active: f.get("active") === "1" }).eq("id", String(f.get("id"))).eq("event_id", ev.id);
  done(ev.id);
}

export async function publishGallery(f: FormData) {
  const { ev } = await eventGuard(String(f.get("event_id")));
  const on = f.get("publish") === "1";
  await adminDb().from("events").update({ gallery_published: on, gallery_published_at: on ? new Date().toISOString() : null }).eq("id", ev.id);
  done(ev.id);
  revalidatePath(`/galerie/${ev.slug}`);
}

/** Freigeben, ablehnen, zurücksetzen, löschen oder Titelbild setzen, für ausgewählte Bilder (ids) oder alle offenen (op=approve_all). */
export async function reviewPhotos(f: FormData) {
  const { staff, ev } = await eventGuard(String(f.get("event_id")));
  const op = String(f.get("op") ?? "");
  const db = adminDb();
  let ids = f.getAll("ids").map(String).filter((x) => /^[0-9a-f-]{36}$/i.test(x));
  if (op === "approve_all") {
    const { data } = await db.from("photos").select("id").eq("event_id", ev.id).eq("status", "pending").limit(5000);
    ids = (data ?? []).map((p) => p.id);
  }
  if (!ids.length) return;
  const now = new Date().toISOString();
  if (op === "approve" || op === "approve_all") await db.from("photos").update({ status: "approved", reviewed_at: now, reviewed_by: staff.userId }).eq("event_id", ev.id).in("id", ids);
  else if (op === "reject") await db.from("photos").update({ status: "rejected", reviewed_at: now, reviewed_by: staff.userId }).eq("event_id", ev.id).in("id", ids);
  else if (op === "pending") await db.from("photos").update({ status: "pending", reviewed_at: null, reviewed_by: null }).eq("event_id", ev.id).in("id", ids);
  else if (op === "cover") {
    await db.from("photos").update({ status: "approved", reviewed_at: now, reviewed_by: staff.userId }).eq("event_id", ev.id).eq("id", ids[0]);
    await db.from("events").update({ gallery_cover_id: ids[0] }).eq("id", ev.id);
  } else if (op === "delete") {
    const { data } = await db.from("photos").select("id, path, thumb_path").eq("event_id", ev.id).in("id", ids);
    await db.from("photos").delete().eq("event_id", ev.id).in("id", ids);
    await removeFiles((data ?? []).flatMap((p) => [p.path, p.thumb_path]));
    await db.from("events").update({ gallery_cover_id: null }).eq("id", ev.id).in("gallery_cover_id", ids);
  }
  done(ev.id);
  revalidatePath(`/galerie/${ev.slug}`);
}
