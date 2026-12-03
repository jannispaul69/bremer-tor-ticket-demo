import { NextResponse } from "next/server";
import { z } from "zod";
import { getStaff } from "@/lib/staff";
import { adminDb } from "@/lib/supabase/admin";
import { staffEvent, type VipRequest } from "@/lib/vip";

// VIP-App für Betreuung und Tresen: offene Aufträge einer Veranstaltung (GET) und Status ändern (POST).
// OFFEN: Beim Umstieg auf das Rechtemodell hier "vip.serve" prüfen.
const SERVE = ["admin", "manager"];

async function guard(eventId: string) {
  const staff = await getStaff();
  if (!staff) return { error: NextResponse.json({ error: "Bitte neu anmelden." }, { status: 401 }) };
  if (!SERVE.includes(staff.role)) return { error: NextResponse.json({ error: "Keine Berechtigung für den VIP-Service." }, { status: 403 }) };
  const ev = await staffEvent(staff, eventId);
  if (!ev) return { error: NextResponse.json({ error: "Keine Berechtigung für diese Veranstaltung." }, { status: 403 }) };
  return { staff, ev };
}

export async function GET(req: Request) {
  const g = await guard(new URL(req.url).searchParams.get("event") ?? "");
  if ("error" in g) return g.error;
  const db = adminDb();
  const since = new Date(Date.now() - 45 * 60e3).toISOString();
  const [{ data: open }, { data: recent }] = await Promise.all([
    db.from("vip_requests").select("*").eq("event_id", g.ev.id).in("status", ["new", "accepted"]).order("created_at").limit(300),
    db.from("vip_requests").select("*").eq("event_id", g.ev.id).in("status", ["done", "cancelled"]).gte("created_at", since).order("created_at", { ascending: false }).limit(60),
  ]);
  return NextResponse.json({ now: new Date().toISOString(), requests: [...((open ?? []) as VipRequest[]), ...((recent ?? []) as VipRequest[])] }, { headers: { "Cache-Control": "no-store" } });
}

const Body = z.object({ event_id: z.string().uuid(), id: z.string().uuid(), action: z.enum(["accept", "done", "cancel", "reopen"]) });

export async function POST(req: Request) {
  const b = Body.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Ungültige Anfrage." }, { status: 400 });
  const g = await guard(b.data.event_id);
  if ("error" in g) return g.error;
  const db = adminDb();
  const { data: cur } = await db.from("vip_requests").select("*").eq("id", b.data.id).eq("event_id", g.ev.id).maybeSingle();
  const r = cur as VipRequest | null;
  if (!r) return NextResponse.json({ error: "Auftrag nicht gefunden." }, { status: 404 });
  const now = new Date().toISOString();
  const who = g.staff.name || g.staff.email.split("@")[0];
  let patch: Record<string, unknown> = {};
  switch (b.data.action) {
    case "accept":
      // Wer zuerst übernimmt, hat ihn. Bereits übernommen: Hinweis statt Überschreiben.
      if (r.status !== "new") return NextResponse.json({ error: r.status === "accepted" ? `Schon übernommen von ${r.accepted_name ?? "jemand anderem"}.` : "Auftrag ist schon erledigt." }, { status: 409 });
      patch = { status: "accepted", accepted_at: now, accepted_by: g.staff.userId, accepted_name: who }; break;
    case "done":
      patch = { status: "done", done_at: now, ...(r.accepted_at ? {} : { accepted_at: now, accepted_by: g.staff.userId, accepted_name: who }) }; break;
    case "cancel":
      patch = { status: "cancelled", done_at: now }; break;
    case "reopen":
      patch = { status: "new", accepted_at: null, accepted_by: null, accepted_name: null, done_at: null }; break;
  }
  let q = db.from("vip_requests").update(patch).eq("id", r.id);
  if (b.data.action === "accept") q = q.eq("status", "new");
  const { data, error } = await q.select("*");
  if (error) return NextResponse.json({ error: "Speichern fehlgeschlagen." }, { status: 500 });
  if (!data?.length) return NextResponse.json({ error: "Gerade von jemand anderem übernommen." }, { status: 409 });
  return NextResponse.json({ ok: true, request: data[0] });
}
