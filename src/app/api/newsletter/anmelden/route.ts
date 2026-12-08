import { NextResponse } from "next/server";
import { subscribe } from "@/lib/newsletter";
import { adminDb } from "@/lib/supabase/admin";

// Anmeldung aus dem Popup auf fremden Websites (Wix). Antwortet mit CORS, damit fetch() von jeder Domain geht.
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type" };

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS });
}

export async function POST(req: Request) {
  let body: Record<string, unknown> = {};
  try { body = await req.json(); } catch { /* leer */ }
  const str = (k: string, max = 200) => String(body[k] ?? "").trim().slice(0, max);
  if (str("website")) return NextResponse.json({ ok: true, status: "sent" }, { headers: CORS }); // Spam-Falle
  const email = str("email").toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return NextResponse.json({ ok: false, error: "email" }, { status: 400, headers: CORS });
  const haus = str("haus", 60);
  let areaIds: string[] = [];
  if (haus && haus !== "alle") {
    const { data } = await adminDb().from("areas").select("id").eq("slug", haus).eq("active", true).maybeSingle();
    if (!data) return NextResponse.json({ ok: false, error: "haus" }, { status: 400, headers: CORS });
    areaIds = [data.id];
  }
  try {
    const r = await subscribe({ email, first_name: str("first_name", 80) || null, area_ids: areaIds, source: `popup:${haus || "alle"}` });
    return NextResponse.json({ ok: true, status: r.status }, { headers: CORS });
  } catch (e) {
    console.error("[newsletter] Popup", (e as Error).message);
    return NextResponse.json({ ok: false, error: "server" }, { status: 500, headers: CORS });
  }
}
