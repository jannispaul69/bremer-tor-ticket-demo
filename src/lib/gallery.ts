import "server-only";
import { adminDb } from "./supabase/admin";
import { isDemo } from "./mode";
import type { Area, EventRow, GalleryAccess, Photo } from "./types";

// Bildergalerie: Speicher (Supabase Storage bzw. Arbeitsspeicher im Testmodus) und Abfragen.
export const BUCKET = "galerie";
export const MAX_FULL_BYTES = 12 * 1024 * 1024;
export const MAX_THUMB_BYTES = 2 * 1024 * 1024;

type Blob_ = { data: Buffer; type: string };
const mem = globalThis as unknown as { __bttPhotos?: Map<string, Blob_> };
const memStore = () => (mem.__bttPhotos ??= new Map());

export async function putFile(path: string, data: Buffer, type: string) {
  if (isDemo()) { memStore().set(path, { data, type }); return; }
  const { error } = await adminDb().storage.from(BUCKET).upload(path, data, { contentType: type, upsert: false, cacheControl: "31536000" });
  if (error) throw new Error("Speichern fehlgeschlagen: " + error.message);
}

export async function removeFiles(paths: (string | null | undefined)[]) {
  const list = paths.filter((p): p is string => !!p && !/^https?:/.test(p));
  if (!list.length) return;
  if (isDemo()) { list.forEach((p) => memStore().delete(p)); return; }
  await adminDb().storage.from(BUCKET).remove(list);
}

/** Antwort mit dem Bild: externe Adresse oder signierter Link per Weiterleitung, im Testmodus direkt aus dem Speicher. */
export async function fileResponse(path: string, isPublic: boolean, downloadName?: string): Promise<Response> {
  const cache = isPublic ? "public, max-age=3600, s-maxage=86400" : "private, max-age=600";
  if (/^https?:/.test(path)) return new Response(null, { status: 302, headers: { Location: path, "Cache-Control": cache } });
  if (isDemo()) {
    const f = memStore().get(path);
    if (!f) return new Response("Bild nicht gefunden (Testversion: nach einem Neustart sind hochgeladene Bilder weg).", { status: 404 });
    const h: Record<string, string> = { "Content-Type": f.type, "Cache-Control": cache };
    if (downloadName) h["Content-Disposition"] = `attachment; filename="${downloadName}"`;
    return new Response(new Uint8Array(f.data), { headers: h });
  }
  const { data, error } = await adminDb().storage.from(BUCKET).createSignedUrl(path, 3600 * 6, downloadName ? { download: downloadName } : undefined);
  if (error || !data) return new Response("Bild nicht gefunden", { status: 404 });
  return new Response(null, { status: 302, headers: { Location: data.signedUrl, "Cache-Control": isPublic ? "public, max-age=3600" : "private, max-age=600" } });
}

export const photoUrl = (id: string, size: "thumb" | "full" = "thumb", token?: string) =>
  `/api/galerie/bild/${id}?g=${size}${token ? `&t=${token}` : ""}`;

/** Gültiger Fotografen-Zugang mit Veranstaltung, sonst null. */
export async function accessByToken(token: string) {
  if (!/^[a-z0-9-]{8,80}$/i.test(token)) return null;
  const { data } = await adminDb().from("gallery_access").select("*, events(id, slug, title, starts_at, venue, city, area_id, areas(name, accent))").eq("token", token).maybeSingle();
  if (!data) return null;
  const a = data as GalleryAccess & { events: Pick<EventRow, "id" | "slug" | "title" | "starts_at" | "venue" | "city" | "area_id"> & { areas: Pick<Area, "name" | "accent"> } };
  const expired = !!a.expires_at && new Date(a.expires_at).getTime() < Date.now();
  return { ...a, usable: a.active && !expired, expired };
}

export type GalleryCard = Pick<EventRow, "id" | "slug" | "title" | "subtitle" | "starts_at" | "venue" | "city" | "image_url"> & {
  gallery_cover_id: string | null; area: Pick<Area, "slug" | "name" | "accent">; count: number; cover: string | null; thumbs: string[];
};

/** Bildadresse für Vorschaubilder: externe Adresse direkt, sonst über die geschützte Bild-Route. */
const thumbSrc = (p: { id: string; thumb_path?: string | null; path?: string | null }) =>
  p.thumb_path && /^https?:/.test(p.thumb_path) ? p.thumb_path : photoUrl(p.id);

/** Veröffentlichte Galerien (neueste zuerst), optional nur ein Haus. Für Galerie-Übersicht, Hausseiten und Startseite. */
export async function getPublishedGalleries(opts: { limit?: number; areaSlug?: string } = {}): Promise<GalleryCard[]> {
  const db = adminDb();
  let q = db.from("events").select("id, slug, title, subtitle, starts_at, venue, city, image_url, gallery_cover_id, areas!inner(slug, name, accent, active)")
    .eq("gallery_published", true).neq("status", "draft").eq("areas.active", true).order("starts_at", { ascending: false });
  if (opts.areaSlug) q = q.eq("areas.slug", opts.areaSlug);
  if (opts.limit) q = q.limit(opts.limit * 2);
  const { data: evs } = await q;
  const events = (evs ?? []) as unknown as (Omit<GalleryCard, "area" | "count" | "cover"> & { areas: GalleryCard["area"] })[];
  if (!events.length) return [];
  const [{ data: stats }, { data: firsts }] = await Promise.all([
    db.from("gallery_stats").select("event_id, approved").in("event_id", events.map((e) => e.id)),
    db.from("photos").select("id, event_id, thumb_path").in("event_id", events.map((e) => e.id)).eq("status", "approved").order("sort").order("uploaded_at").limit(2000),
  ]);
  const count = new Map(((stats ?? []) as { event_id: string; approved: number }[]).map((s) => [s.event_id, s.approved]));
  const byEvent = new Map<string, { id: string; thumb_path: string | null }[]>();
  for (const p of (firsts ?? []) as { id: string; event_id: string; thumb_path: string | null }[]) {
    const l = byEvent.get(p.event_id) ?? [];
    if (l.length < 6) l.push(p);
    byEvent.set(p.event_id, l);
  }
  return events
    .map(({ areas, ...e }) => {
      const list = byEvent.get(e.id) ?? [];
      const coverP = (e.gallery_cover_id && list.find((p) => p.id === e.gallery_cover_id)) || null;
      const cover = coverP ? thumbSrc(coverP) : e.gallery_cover_id ? photoUrl(e.gallery_cover_id) : list[0] ? thumbSrc(list[0]) : e.image_url;
      return { ...e, area: areas, count: count.get(e.id) ?? 0, cover, thumbs: list.map(thumbSrc) };
    })
    .filter((g) => g.count > 0)
    .slice(0, opts.limit ?? 1000);
}

/** Öffentliche Galerie einer Veranstaltung oder null, wenn (noch) nicht veröffentlicht. */
export async function getGallery(slug: string) {
  const db = adminDb();
  const { data: ev } = await db.from("events").select("*, areas!inner(*)").eq("slug", slug).neq("status", "draft").eq("gallery_published", true).maybeSingle();
  if (!ev || !(ev as { areas: Area }).areas.active) return null;
  const { areas, ...event } = ev as EventRow & { areas: Area };
  const { data: photos } = await db.from("photos").select("id, width, height, photographer").eq("event_id", event.id).eq("status", "approved")
    .order("sort").order("uploaded_at").limit(5000);
  return { event, area: areas, photos: (photos ?? []) as Pick<Photo, "id" | "width" | "height" | "photographer">[] };
}

/** Anzahl und drei Vorschaubilder für den Hinweis auf der Veranstaltungsseite. */
export async function galleryTeaser(eventId: string) {
  const db = adminDb();
  const [{ data: st }, { data: ph }] = await Promise.all([
    db.from("gallery_stats").select("approved").eq("event_id", eventId).maybeSingle(),
    db.from("photos").select("id").eq("event_id", eventId).eq("status", "approved").order("sort").order("uploaded_at").limit(3),
  ]);
  return { count: (st as { approved: number } | null)?.approved ?? 0, ids: ((ph ?? []) as { id: string }[]).map((p) => p.id) };
}

/** Erkennt JPEG/PNG/WebP an den ersten Bytes, damit nur echte Bilder gespeichert werden. */
export function sniffImage(b: Buffer): "image/jpeg" | "image/png" | "image/webp" | null {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (b.length > 12 && b.subarray(0, 4).toString() === "RIFF" && b.subarray(8, 12).toString() === "WEBP") return "image/webp";
  return null;
}
