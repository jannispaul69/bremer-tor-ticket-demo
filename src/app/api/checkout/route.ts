import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { adminDb } from "@/lib/supabase/admin";
import { currentUser } from "@/lib/supabase/server";
import { friendlyError } from "@/lib/errors";
import { checkoutStaffOnly, LOCKED_MESSAGE } from "@/lib/payments";
import { getStaff } from "@/lib/staff";
import { beginPayment, releaseCheckout, sendConfirmation } from "@/lib/orders";
import { subscribe } from "@/lib/newsletter";

const uuid = z.string().uuid();
const Item = z.discriminatedUnion("type", [
  z.object({ type: z.literal("ticket"), category_id: uuid, quantity: z.number().int().min(1).max(100) }),
  z.object({ type: z.literal("package"), package_id: uuid, quantity: z.number().int().min(1).max(20) }),
  z.object({ type: z.literal("addon"), addon_id: uuid, event_id: uuid, quantity: z.number().int().min(1).max(100) }),
  z.object({
    type: z.literal("voucher"), area_id: uuid, amount_cents: z.number().int().min(500).max(100000), quantity: z.number().int().min(1).max(10),
    recipient_name: z.string().max(80).optional(), message: z.string().max(300).optional(), design: z.string().max(30).optional(),
    delivery: z.enum(["email", "print", "post"]).default("email"),
    ship_to: z.object({ name: z.string().trim().min(1).max(80), street: z.string().trim().min(1).max(120), zip: z.string().trim().regex(/^\d{5}$/), city: z.string().trim().min(1).max(80) }).optional(),
  }),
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
  billing: z.object({ company: z.string().trim().min(2).max(120), street: z.string().trim().min(2).max(120), zip: z.string().trim().regex(/^\d{5}$/), city: z.string().trim().min(1).max(80), vat_id: z.string().trim().max(20).optional() }).optional(),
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

  // Ein Einkauf kann Artikel mehrerer Häuser enthalten: create_checkout legt je Haus eine Bestellung an, bezahlt wird einmal.
  const { data, error } = await db.rpc("create_checkout", {
    p: {
      customer: b.customer, items: b.items, discount_code: b.discount_code, voucher_code: b.voucher_code,
      utm, referrer: store.get("btt_ref")?.value ?? null, channel: utm.source ? null : store.get("btt_ref")?.value ? "Verweis" : "Direkt",
      user_id: user?.id ?? null,
    },
  });
  if (error) return NextResponse.json({ error: friendlyError(error.message) }, { status: 409 });
  type R = { order_id: string; order_no: string; access_token: string; total_cents: number; status: string };
  const rs = (data as { orders: R[] }).orders;
  const lead = rs[0];
  const open = rs.filter((r) => r.status !== "paid");
  if (b.billing) await db.from("orders").update({ billing: b.billing }).in("id", rs.map((r) => r.order_id));

  if (open.length && checkoutStaffOnly() && !(await getStaff())) {
    await releaseCheckout(open[0].order_id, "cancelled");
    return NextResponse.json({ error: LOCKED_MESSAGE }, { status: 403 });
  }

  // Newsletter-Häkchen: Anmeldung für die Häuser der Bestellung, erst nach Klick in der Bestätigungsmail aktiv (Double-Opt-in)
  if (b.customer.marketing_optin) {
    const { data: oa } = await db.from("orders").select("area_id").in("id", rs.map((r) => r.order_id));
    await subscribe({ email: b.customer.email, first_name: b.customer.first_name, area_ids: (oa ?? []).map((x) => x.area_id as string), source: "checkout" })
      .catch((e) => console.error("[newsletter] Anmeldung beim Kauf fehlgeschlagen", (e as Error).message));
  }

  if (!open.length) {
    for (const r of rs) await sendConfirmation(r.order_id);
    return NextResponse.json({ redirect: `/bestellung/${lead.order_id}?t=${lead.access_token}` });
  }

  const { data: os } = await db.from("orders").select("id, order_no, access_token, total_cents, areas(name), order_items(name, quantity, unit_price_cents)").in("id", open.map((r) => r.order_id));
  const orders = (os ?? []) as unknown as { id: string; order_no: string; access_token: string; total_cents: number; areas: { name: string }; order_items: { name: string; quantity: number; unit_price_cents: number }[] }[];
  orders.sort((x, y) => open.findIndex((r) => r.order_id === x.id) - open.findIndex((r) => r.order_id === y.id));
  const first = orders[0];
  try {
    const pay = await beginPayment({
      id: first.id, order_no: orders.map((o) => o.order_no).join(" + "), access_token: first.access_token,
      total_cents: orders.reduce((s, o) => s + o.total_cents, 0),
      area_name: orders.map((o) => o.areas.name).join(", "), email: b.customer.email, lines: orders.flatMap((o) => o.order_items),
    }, orders.map((o) => o.id));
    return NextResponse.json({ redirect: pay.redirectUrl });
  } catch (e) {
    await releaseCheckout(first.id, "cancelled");
    console.error("[checkout] Zahlung konnte nicht gestartet werden", e);
    return NextResponse.json({ error: "Die Zahlung konnte nicht gestartet werden. Bitte später erneut versuchen." }, { status: 502 });
  }
}
