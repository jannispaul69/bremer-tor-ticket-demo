import { NextResponse } from "next/server";
import { z } from "zod";
import { can, getStaff } from "@/lib/staff";
import { adminDb } from "@/lib/supabase/admin";
import { pushTest } from "@/lib/push";

// Gerät für Push-Nachrichten der VIP-App an- und abmelden (POST/DELETE), Testnachricht (PUT).
const Sub = z.object({
  endpoint: z.string().url().max(1000),
  keys: z.object({ p256dh: z.string().min(10).max(200), auth: z.string().min(4).max(100) }),
});
const Body = z.object({
  subscription: Sub,
  zone_ids: z.array(z.string().uuid()).max(50).default([]),
  kinds: z.array(z.enum(["order", "call", "bill"])).max(3).default(["order", "call", "bill"]),
  device: z.string().max(120).optional(),
});

async function staffOrError() {
  const staff = await getStaff();
  if (!staff) return { error: NextResponse.json({ error: "Bitte neu anmelden." }, { status: 401 }) };
  if (!can(staff, "vip.serve")) return { error: NextResponse.json({ error: "Keine Berechtigung." }, { status: 403 }) };
  return { staff };
}

export async function POST(req: Request) {
  const g = await staffOrError();
  if ("error" in g) return g.error;
  const b = Body.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Ungültige Anfrage." }, { status: 400 });
  const { subscription: s, zone_ids, kinds, device } = b.data;
  const row = { user_id: g.staff.userId, endpoint: s.endpoint, p256dh: s.keys.p256dh, auth: s.keys.auth, zone_ids, kinds, device: device ?? null };
  const db = adminDb();
  const { data: cur } = await db.from("push_subscriptions").select("id").eq("endpoint", s.endpoint).maybeSingle();
  const { error } = cur ? await db.from("push_subscriptions").update(row).eq("id", cur.id) : await db.from("push_subscriptions").insert(row);
  if (error) return NextResponse.json({ error: "Speichern fehlgeschlagen." }, { status: 500 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const g = await staffOrError();
  if ("error" in g) return g.error;
  const b = z.object({ endpoint: z.string().url().max(1000) }).safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Ungültige Anfrage." }, { status: 400 });
  await adminDb().from("push_subscriptions").delete().eq("endpoint", b.data.endpoint).eq("user_id", g.staff.userId);
  return NextResponse.json({ ok: true });
}

export async function PUT() {
  const g = await staffOrError();
  if ("error" in g) return g.error;
  return NextResponse.json(await pushTest(g.staff.userId));
}
