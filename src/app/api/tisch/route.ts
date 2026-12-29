import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { adminDb } from "@/lib/supabase/admin";
import { currentUser } from "@/lib/supabase/server";
import { friendlyError } from "@/lib/errors";
import { checkoutStaffOnly, LOCKED_MESSAGE } from "@/lib/payments";
import { getStaff } from "@/lib/staff";
import { beginPayment, sendConfirmation } from "@/lib/orders";

const Body = z.object({
  event_id: z.string().uuid(),
  table_id: z.string().uuid(),
  guests: z.number().int().min(1).max(100),
  note: z.string().max(500).optional(),
  customer: z.object({
    email: z.string().trim().email().max(200),
    first_name: z.string().trim().min(1).max(80),
    last_name: z.string().trim().min(1).max(80),
    phone: z.string().trim().min(5).max(40),
    marketing_optin: z.boolean().default(false),
  }),
  accept_terms: z.literal(true),
});

// Tischreservierung: Bestellung mit Anzahlung anlegen und zur Zahlung weiterleiten (ohne Anzahlung sofort bestätigt).
export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Bitte alle Pflichtfelder ausfüllen und die AGB bestätigen." }, { status: 400 });
  const b = parsed.data;
  const db = adminDb();
  const store = await cookies();
  let utm: Record<string, string | null> = {};
  try { utm = JSON.parse(store.get("btt_utm")?.value || "{}"); } catch {}
  const user = await currentUser().catch(() => null);

  const { data, error } = await db.rpc("create_table_order", {
    p: { ...b, utm, referrer: store.get("btt_ref")?.value ?? null, channel: utm.source ? null : store.get("btt_ref")?.value ? "Verweis" : "Direkt", user_id: user?.id ?? null },
  });
  if (error) return NextResponse.json({ error: friendlyError(error.message) }, { status: 409 });
  const r = data as { order_id: string; order_no: string; access_token: string; total_cents: number; status: string };

  if (r.status === "paid") {
    await sendConfirmation(r.order_id);
    return NextResponse.json({ redirect: `/bestellung/${r.order_id}?t=${r.access_token}` });
  }
  if (checkoutStaffOnly() && !(await getStaff())) {
    await db.rpc("release_order", { p_order_id: r.order_id, p_status: "cancelled" });
    return NextResponse.json({ error: LOCKED_MESSAGE }, { status: 403 });
  }
  const { data: o } = await db.from("orders").select("id, order_no, access_token, total_cents, areas(name), order_items(name, quantity, unit_price_cents)").eq("id", r.order_id).single();
  const order = o as unknown as { id: string; order_no: string; access_token: string; total_cents: number; areas: { name: string }; order_items: { name: string; quantity: number; unit_price_cents: number }[] };
  try {
    const pay = await beginPayment({
      id: order.id, order_no: order.order_no, access_token: order.access_token, total_cents: order.total_cents,
      area_name: order.areas.name, email: b.customer.email, lines: order.order_items,
    }, [order.id]);
    return NextResponse.json({ redirect: pay.redirectUrl });
  } catch (e) {
    await db.rpc("release_order", { p_order_id: order.id, p_status: "cancelled" });
    console.error("[tisch] Zahlung konnte nicht gestartet werden", e);
    return NextResponse.json({ error: "Die Zahlung konnte nicht gestartet werden. Bitte später erneut versuchen." }, { status: 502 });
  }
}
