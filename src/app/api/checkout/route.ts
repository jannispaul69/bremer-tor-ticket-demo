import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { adminDb } from "@/lib/supabase/admin";
import { currentUser } from "@/lib/supabase/server";
import { friendlyError } from "@/lib/errors";
import { paymentProvider, startPayment } from "@/lib/payments";
import { sendConfirmation } from "@/lib/orders";
import { subscribe } from "@/lib/newsletter";

const uuid = z.string().uuid();
const Item = z.discriminatedUnion("type", [
  z.object({ type: z.literal("ticket"), category_id: uuid, quantity: z.number().int().min(1).max(100) }),
  z.object({ type: z.literal("package"), package_id: uuid, quantity: z.number().int().min(1).max(20) }),
  z.object({ type: z.literal("addon"), addon_id: uuid, event_id: uuid, quantity: z.number().int().min(1).max(100) }),
  z.object({ type: z.literal("voucher"), area_id: uuid, amount_cents: z.number().int().min(500).max(100000), quantity: z.number().int().min(1).max(10), recipient_name: z.string().max(80).optional(), message: z.string().max(300).optional() }),
]);
const Body = z.object({
  customer: z.object({
    email: z.string().email().max(200),
    first_name: z.string().trim().min(1).max(80),
    last_name: z.string().trim().min(1).max(80),
    phone: z.string().max(40).optional(),
    zip: z.string().max(10).optional(),
    city: z.string().max(80).optional(),
    marketing_optin: z.boolean().default(false),
  }),
  items: z.array(Item).min(1).max(30),
  discount_code: z.string().max(40).optional(),
  voucher_code: z.string().max(40).optional(),
  accept_terms: z.literal(true),
});

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Bitte alle Pflichtfelder ausfüllen und die AGB bestätigen." }, { status: 400 });
  const b = parsed.data;
  const db = adminDb();

  // Abgelaufene Reservierungen nebenbei freigeben (zusätzlich läuft ein täglicher Cron)
  if (Math.random() < 0.2) await db.rpc("expire_orders");

  const store = await cookies();
  let utm: Record<string, string | null> = {};
  try { utm = JSON.parse(store.get("btt_utm")?.value || "{}"); } catch {}
  const user = await currentUser().catch(() => null);

  const { data, error } = await db.rpc("create_order", {
    p: {
      customer: b.customer, items: b.items, discount_code: b.discount_code, voucher_code: b.voucher_code,
      utm, referrer: store.get("btt_ref")?.value ?? null, channel: utm.source ? null : store.get("btt_ref")?.value ? "Verweis" : "Direkt",
      user_id: user?.id ?? null,
    },
  });
  if (error) return NextResponse.json({ error: friendlyError(error.message) }, { status: 409 });
  const r = data as { order_id: string; order_no: string; access_token: string; total_cents: number; status: string };

  // Newsletter-Häkchen: Anmeldung für das Haus der Bestellung, erst nach Klick in der Bestätigungsmail aktiv (Double-Opt-in)
  if (b.customer.marketing_optin) {
    const { data: oa } = await db.from("orders").select("area_id").eq("id", r.order_id).single();
    await subscribe({ email: b.customer.email, first_name: b.customer.first_name, area_ids: oa?.area_id ? [oa.area_id] : [], source: "checkout" })
      .catch((e) => console.error("[newsletter] Anmeldung beim Kauf fehlgeschlagen", (e as Error).message));
  }

  if (r.status === "paid") {
    await sendConfirmation(r.order_id);
    return NextResponse.json({ redirect: `/bestellung/${r.order_id}?t=${r.access_token}` });
  }

  const { data: o } = await db.from("orders").select("id, order_no, access_token, total_cents, areas(name), order_items(name, quantity, unit_price_cents)").eq("id", r.order_id).single();
  const order = o as unknown as { id: string; order_no: string; access_token: string; total_cents: number; areas: { name: string }; order_items: { name: string; quantity: number; unit_price_cents: number }[] };
  try {
    const pay = await startPayment({
      id: order.id, order_no: order.order_no, access_token: order.access_token, total_cents: order.total_cents,
      area_name: order.areas.name, email: b.customer.email, lines: order.order_items,
    });
    await db.from("orders").update({ payment_provider: paymentProvider() }).eq("id", order.id);
    return NextResponse.json({ redirect: pay.redirectUrl });
  } catch (e) {
    await db.rpc("release_order", { p_order_id: order.id, p_status: "cancelled" });
    console.error("[checkout] Zahlung konnte nicht gestartet werden", e);
    return NextResponse.json({ error: "Die Zahlung konnte nicht gestartet werden. Bitte später erneut versuchen." }, { status: 502 });
  }
}
