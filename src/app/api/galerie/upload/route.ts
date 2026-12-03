import { NextResponse } from "next/server";
import { adminDb } from "@/lib/supabase/admin";
import { can, canArea, getStaff } from "@/lib/staff";
import { accessByToken, MAX_FULL_BYTES, MAX_THUMB_BYTES, photoUrl, putFile, sniffImage } from "@/lib/gallery";

export const runtime = "nodejs";

const EXT = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as const;
const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

/**
 * Ein Bild hochladen (das Handy verkleinert es vorher und schickt Bild + Vorschaubild).
 * Zugang entweder über den Fotografen-Link (Feld token, Bild wartet auf Freigabe)
 * oder als angemeldete Verwaltung (Feld event_id, Bild ist sofort freigegeben).
 */
export async function POST(req: Request) {
  let form: FormData;
  try { form = await req.formData(); } catch { return fail(400, "Ungültige Anfrage."); }
  const token = String(form.get("token") ?? "");
  const db = adminDb();

  let eventId: string, areaId: string, accessId: string | null = null, photographer: string | null, status: "pending" | "approved", reviewer: string | null = null;
  if (token) {
    const a = await accessByToken(token);
    if (!a) return fail(403, "Dieser Zugang ist ungültig.");
    if (!a.usable) return fail(403, a.expired ? "Dieser Zugang ist abgelaufen." : "Dieser Zugang wurde deaktiviert.");
    eventId = a.event_id; areaId = a.area_id; accessId = a.id; photographer = a.name; status = "pending";
    const { count } = await db.from("photos").select("id", { count: "exact", head: true }).eq("access_id", a.id);
    if ((count ?? 0) >= 3000) return fail(429, "Maximal 3000 Bilder je Zugang.");
    await db.from("gallery_access").update({ last_used_at: new Date().toISOString() }).eq("id", a.id);
  } else {
    const staff = await getStaff();
    if (!staff || !can(staff, "gallery")) return fail(401, "Bitte anmelden.");
    const { data: ev } = await db.from("events").select("id, area_id").eq("id", String(form.get("event_id") ?? "")).maybeSingle();
    if (!ev || !canArea(staff, ev.area_id)) return fail(403, "Keine Berechtigung für diese Veranstaltung.");
    eventId = ev.id; areaId = ev.area_id; photographer = String(form.get("photographer") ?? "").trim().slice(0, 80) || null; status = "approved"; reviewer = staff.userId;
  }

  const full = form.get("file"), thumb = form.get("thumb");
  if (!(full instanceof File) || full.size === 0) return fail(400, "Kein Bild erhalten.");
  if (full.size > MAX_FULL_BYTES) return fail(413, "Bild ist zu groß (max. 12 MB).");
  const fullBuf = Buffer.from(await full.arrayBuffer());
  const type = sniffImage(fullBuf);
  if (!type) return fail(415, "Nur JPEG, PNG oder WebP.");
  let thumbBuf: Buffer | null = null, thumbType: keyof typeof EXT | null = null;
  if (thumb instanceof File && thumb.size > 0 && thumb.size <= MAX_THUMB_BYTES) {
    thumbBuf = Buffer.from(await thumb.arrayBuffer());
    thumbType = sniffImage(thumbBuf);
    if (!thumbType) thumbBuf = null;
  }

  const id = crypto.randomUUID();
  const base = `${areaId}/${eventId}/${id}`;
  const path = `${base}.${EXT[type]}`;
  const thumbPath = thumbBuf && thumbType ? `${base}_t.${EXT[thumbType]}` : null;
  await putFile(path, fullBuf, type);
  if (thumbBuf && thumbPath) await putFile(thumbPath, thumbBuf, thumbType!);

  const int = (k: string) => { const n = Math.round(Number(form.get(k))); return Number.isFinite(n) && n > 0 && n < 100000 ? n : null; };
  const { error } = await db.from("photos").insert({
    id, event_id: eventId, area_id: areaId, access_id: accessId, photographer, path, thumb_path: thumbPath,
    width: int("width"), height: int("height"), bytes: fullBuf.length, original_name: String(form.get("name") ?? "").slice(0, 200) || null,
    status, reviewed_at: reviewer ? new Date().toISOString() : null, reviewed_by: reviewer,
  });
  if (error) return fail(500, "Speichern fehlgeschlagen.");
  return NextResponse.json({ id, status, thumb: photoUrl(id, "thumb", token || undefined) });
}
