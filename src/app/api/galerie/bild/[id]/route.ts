import { adminDb } from "@/lib/supabase/admin";
import { can, canArea, getStaff } from "@/lib/staff";
import { fileResponse } from "@/lib/gallery";

export const runtime = "nodejs";

/**
 * Liefert ein Galeriebild aus (?g=thumb|full, ?dl=1 zum Herunterladen).
 * Öffentlich nur, wenn freigegeben und die Galerie veröffentlicht ist. Sonst nur für die Verwaltung des Bereichs
 * oder für den Fotografen-Zugang, über den das Bild hochgeladen wurde (?t=token).
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("Nicht gefunden", { status: 404 });
  const url = new URL(req.url);
  const db = adminDb();
  const { data: p } = await db.from("photos").select("id, area_id, access_id, path, thumb_path, status, events(gallery_published, slug)").eq("id", id).maybeSingle();
  if (!p) return new Response("Nicht gefunden", { status: 404 });
  const ev = p.events as unknown as { gallery_published: boolean; slug: string } | null;
  const isPublic = p.status === "approved" && !!ev?.gallery_published;
  let ok = isPublic;
  const token = url.searchParams.get("t");
  if (!ok && token && p.access_id) {
    const { data: a } = await db.from("gallery_access").select("id").eq("id", p.access_id).eq("token", token).maybeSingle();
    ok = !!a;
  }
  if (!ok) {
    const staff = await getStaff();
    ok = !!staff && can(staff, "gallery") && canArea(staff, p.area_id);
  }
  if (!ok) return new Response("Nicht gefunden", { status: 404 });
  const path = url.searchParams.get("g") === "full" ? p.path : p.thumb_path ?? p.path;
  const ext = path.split("?")[0].split(".").pop()?.toLowerCase();
  const name = url.searchParams.get("dl") ? `${ev?.slug ?? "foto"}-${id.slice(0, 8)}.${ext && ext.length <= 4 ? ext : "jpg"}` : undefined;
  return fileResponse(path, isPublic, name);
}
