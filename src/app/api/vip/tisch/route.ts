import { NextResponse, after } from "next/server";
import { cookies } from "next/headers";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { adminDb } from "@/lib/supabase/admin";
import { pushVipRequest } from "@/lib/push";
import { currentVipEvent, menuFor, tableByToken, type VipLine, type VipRequest } from "@/lib/vip";

// Gast am Tisch: Auftrag senden (POST) und eigene Aufträge mit Status abfragen (GET). Kein Konto nötig, der Tisch-Code reicht.
const COOKIE = "btt_vip";
const Body = z.object({
  token: z.string().min(8).max(64),
  kind: z.enum(["order", "call", "bill"]),
  items: z.array(z.object({ id: z.string().uuid(), qty: z.number().int().min(1).max(20) })).max(30).default([]),
  note: z.string().max(300).optional(),
});
const OPEN = ["new", "accepted"];

async function context(token: string) {
  const t = await tableByToken(token);
  if (!t || !t.usable) return { error: "Dieser Tisch-Code ist nicht (mehr) aktiv. Bitte das Personal ansprechen." } as const;
  const ev = await currentVipEvent(t.area.id);
  if (!ev) return { error: "Der VIP-Service ist gerade nicht geöffnet." } as const;
  return { t, ev } as const;
}

const pub = (r: VipRequest) => ({ id: r.id, kind: r.kind, items: r.items, total_cents: r.total_cents, note: r.note, status: r.status, created_at: r.created_at, accepted_name: r.accepted_name });

export async function GET(req: Request) {
  const token = new URL(req.url).searchParams.get("token") ?? "";
  const ctx = await context(token);
  if ("error" in ctx) return NextResponse.json({ open: false, error: ctx.error, requests: [] });
  const key = (await cookies()).get(COOKIE)?.value;
  if (!key) return NextResponse.json({ open: true, requests: [] });
  const { data } = await adminDb().from("vip_requests").select("*").eq("event_id", ctx.ev.id).eq("table_id", ctx.t.table.id).eq("guest_key", key)
    .order("created_at", { ascending: false }).limit(20);
  return NextResponse.json({ open: true, requests: ((data ?? []) as VipRequest[]).map(pub) }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: Request) {
  const b = Body.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Ungültige Anfrage." }, { status: 400 });
  const ctx = await context(b.data.token);
  if ("error" in ctx) return NextResponse.json({ error: ctx.error }, { status: 409 });
  const { t, ev } = ctx;
  const db = adminDb();
  const jar = await cookies();
  let key = jar.get(COOKIE)?.value;
  if (!key || !/^[0-9a-f-]{36}$/.test(key)) key = randomUUID();

  const { data: openRows } = await db.from("vip_requests").select("*").eq("event_id", ev.id).eq("table_id", t.table.id).in("status", OPEN);
  const open = (openRows ?? []) as VipRequest[];

  // Ruf oder Rechnung nicht doppelt: Ist schon einer offen, bleibt es bei dem.
  if (b.data.kind !== "order") {
    const same = open.find((r) => r.kind === b.data.kind);
    if (same) return NextResponse.json({ ok: true, duplicate: true, request: pub(same) });
  } else if (open.filter((r) => r.kind === "order").length >= 8) {
    return NextResponse.json({ error: "Es sind schon viele Bestellungen für diesen Tisch offen. Bitte kurz warten oder den Betreuer rufen." }, { status: 429 });
  }

  let lines: VipLine[] = [];
  let total = 0;
  if (b.data.kind === "order") {
    const menu = await menuFor(ev.id, t.zone.id);
    const byId = new Map(menu.map((m) => [m.id, m]));
    const qty = new Map<string, number>();
    for (const i of b.data.items) qty.set(i.id, Math.min(20, (qty.get(i.id) ?? 0) + i.qty));
    for (const [id, q] of qty) {
      const m = byId.get(id);
      if (!m) return NextResponse.json({ error: "Ein Artikel ist nicht mehr bestellbar. Bitte die Seite neu laden." }, { status: 409 });
      lines.push({ id, name: m.name, qty: q, price_cents: m.price_cents });
      total += q * m.price_cents;
    }
    if (!lines.length) return NextResponse.json({ error: "Bitte mindestens einen Artikel wählen." }, { status: 400 });
  } else lines = [];

  const { data, error } = await db.from("vip_requests").insert({
    event_id: ev.id, area_id: t.area.id, zone_id: t.zone.id, table_id: t.table.id, kind: b.data.kind, items: lines, total_cents: total,
    note: b.data.note?.trim() || null, guest_key: key,
  }).select("*").single();
  if (error || !data) return NextResponse.json({ error: "Konnte nicht gesendet werden. Bitte erneut versuchen." }, { status: 500 });
  const created = data as VipRequest;
  // Push an Betreuung/Tresen erst nach der Antwort, damit der Gast nicht wartet.
  after(() => pushVipRequest(created, { table: t.table.label, zone: t.zone.name }).catch((e) => console.error("[push]", e)));
  const res = NextResponse.json({ ok: true, request: pub(created) });
  res.cookies.set(COOKIE, key, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 60 * 60 * 18, path: "/" });
  return res;
}
