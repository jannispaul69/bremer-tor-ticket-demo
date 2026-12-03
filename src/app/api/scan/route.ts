import { NextResponse } from "next/server";
import { z } from "zod";
import { can, canArea, getStaff } from "@/lib/staff";
import { adminDb } from "@/lib/supabase/admin";
import { parseQr } from "@/lib/qr";

const Body = z.object({ raw: z.string().min(1).max(300), event_id: z.string().uuid(), device: z.string().max(60).optional(), undo: z.boolean().optional() });

export async function POST(req: Request) {
  const staff = await getStaff();
  if (!staff) return NextResponse.json({ error: "Bitte neu anmelden." }, { status: 401 });
  if (!can(staff, "scan")) return NextResponse.json({ error: "Keine Berechtigung für den Einlass." }, { status: 403 });
  const b = Body.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Ungültige Anfrage" }, { status: 400 });
  const db = adminDb();
  const { data: ev } = await db.from("events").select("id, area_id").eq("id", b.data.event_id).single();
  if (!ev || !canArea(staff, ev.area_id)) return NextResponse.json({ error: "Keine Berechtigung für diese Veranstaltung." }, { status: 403 });

  const parsed = parseQr(b.data.raw);
  if (b.data.undo) {
    if (parsed) await db.rpc("undo_check_in", { p_ticket_no: parsed.ticketNo, p_user: staff.userId });
  }
  let result: Record<string, unknown>;
  if (b.data.undo) {
    result = { result: "undone", ticket_no: parsed?.ticketNo };
  } else if (!parsed) {
    // Gefälschter oder fremder Code: trotzdem protokollieren
    const { data } = await db.rpc("check_in", { p_ticket_no: "", p_event_id: ev.id, p_device: b.data.device ?? null, p_user: staff.userId, p_raw: b.data.raw });
    result = data;
  } else {
    const { data, error } = await db.rpc("check_in", { p_ticket_no: parsed.ticketNo, p_event_id: ev.id, p_device: b.data.device ?? null, p_user: staff.userId, p_raw: b.data.raw });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    result = { ...data, manual: !parsed.signed };
  }
  const [{ count: sold }, { count: inside }] = await Promise.all([
    db.from("tickets").select("id", { count: "exact", head: true }).eq("event_id", ev.id).eq("status", "valid"),
    db.from("tickets").select("id", { count: "exact", head: true }).eq("event_id", ev.id).eq("status", "valid").not("checked_in_at", "is", null),
  ]);
  return NextResponse.json({ ...result, sold, inside });
}
