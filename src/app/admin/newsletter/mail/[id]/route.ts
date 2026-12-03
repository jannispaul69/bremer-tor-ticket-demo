import { requirePerm } from "@/lib/staff";
import { adminDb } from "@/lib/supabase/admin";

// Gespeicherte Mail aus dem Versandprotokoll ansehen (nur Testmodus/ohne Mail-Anbieter wird der Inhalt gespeichert).
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const staff = await requirePerm("newsletter");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("Nicht gefunden", { status: 404 });
  const { data } = await adminDb().from("mail_log").select("html, area_id").eq("id", id).maybeSingle();
  if (!data?.html || (data.area_id && staff.areaIds && !staff.areaIds.includes(data.area_id))) return new Response("Kein Inhalt gespeichert", { status: 404 });
  return new Response(data.html, { headers: { "Content-Type": "text/html; charset=utf-8", "X-Robots-Tag": "noindex" } });
}
