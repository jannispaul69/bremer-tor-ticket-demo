"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import QRCode from "qrcode";
import { z } from "zod";
import { adminDb } from "@/lib/supabase/admin";
import { can, canArea, requirePerm } from "@/lib/staff";
import { friendlyError } from "@/lib/errors";
import { abortPayment, beginPayment, refundPayment, sendConfirmation } from "@/lib/orders";
import { siteUrl } from "@/lib/mode";

const WALK_IN = "abendkasse@kasse.invalid";
const cents = (v: FormDataEntryValue | null) => Math.max(0, Math.round(parseFloat(String(v ?? "0").replace(",", ".")) * 100) || 0);

async function myShift(shiftId: string) {
  const staff = await requirePerm("pos");
  const { data: shift } = await adminDb().from("pos_shifts").select("*").eq("id", shiftId).maybeSingle();
  if (!shift || !canArea(staff, shift.area_id)) throw new Error("Keine Berechtigung für diese Kasse.");
  return { staff, shift };
}

async function orderInMyArea(orderId: string) {
  const staff = await requirePerm("pos");
  const { data: o } = await adminDb().from("orders").select("id, order_no, area_id, status, shift_id, total_cents, refunded_cents, payment_provider, payment_ref, access_token, payment_method, customers(email)").eq("id", orderId).maybeSingle();
  if (!o || !o.shift_id || !canArea(staff, o.area_id)) throw new Error("Keine Berechtigung.");
  return { staff, o: o as typeof o & { customers: { email: string } } };
}

/** Kasse öffnen: Schicht mit Wechselgeld starten. */
export async function openShift(f: FormData) {
  const staff = await requirePerm("pos");
  const areaId = String(f.get("area_id"));
  if (!canArea(staff, areaId)) return;
  const db = adminDb();
  const { data: open } = await db.from("pos_shifts").select("id").eq("opened_by", staff.userId).is("closed_at", null).maybeSingle();
  if (!open) {
    await db.from("pos_shifts").insert({
      area_id: areaId, opened_by: staff.userId, opening_cash_cents: cents(f.get("opening_cash")),
      register_name: String(f.get("register_name") ?? "").trim().slice(0, 40) || "Kasse 1",
    });
  }
  redirect("/kasse");
}

/** Kassensturz: gezähltes Bargeld eintragen, Schicht schließen, Bericht zeigen. */
export async function closeShift(f: FormData) {
  const { staff, shift } = await myShift(String(f.get("shift_id")));
  if (shift.opened_by !== staff.userId && !can(staff, "pos.manage")) throw new Error("Nur die eigene Kasse kann geschlossen werden.");
  const db = adminDb();
  if (!shift.closed_at) {
    const { data: sum } = await db.rpc("pos_shift_summary", { p_shift: shift.id });
    await db.from("pos_shifts").update({
      closed_at: new Date().toISOString(), closed_by: staff.userId, counted_cash_cents: cents(f.get("counted_cash")),
      expected_cash_cents: (sum as { expected_cash_cents: number }).expected_cash_cents,
      note: String(f.get("note") ?? "").trim().slice(0, 500) || null,
    }).eq("id", shift.id);
  }
  revalidatePath("/admin/kasse");
  redirect(`/kasse/bericht/${shift.id}`);
}

const SaleInput = z.object({
  shiftId: z.string().uuid(),
  eventId: z.string().uuid(),
  items: z.array(z.discriminatedUnion("type", [
    z.object({ type: z.literal("ticket"), category_id: z.string().uuid(), quantity: z.number().int().min(1).max(100) }),
    z.object({ type: z.literal("addon"), addon_id: z.string().uuid(), event_id: z.string().uuid(), quantity: z.number().int().min(1).max(100) }),
  ])).min(1).max(30),
  method: z.enum(["bar", "karte", "online"]),
  cashGivenCents: z.number().int().min(0).max(1_000_000).optional(),
  email: z.string().trim().max(200).optional(),
  firstName: z.string().trim().max(80).optional(),
  lastName: z.string().trim().max(80).optional(),
  checkIn: z.boolean().default(false),
  discountCode: z.string().trim().max(40).optional(),
});
export type SaleInput = z.input<typeof SaleInput>;

export type SaleResult =
  | { ok: false; error: string }
  | {
      ok: true; orderId: string; orderNo: string; status: string; totalCents: number; token: string;
      changeCents?: number; payUrl?: string; payQr?: string; tickets?: { ticket_no: string; category: string }[];
    };

async function afterPaid(orderId: string, eventId: string, checkIn: boolean, userId: string, mail = true) {
  const db = adminDb();
  const { data: o } = await db.from("orders").select("customers(email), tickets(ticket_no, ticket_categories(name))").eq("id", orderId).single();
  const r = o as unknown as { customers: { email: string }; tickets: { ticket_no: string; ticket_categories: { name: string } }[] };
  if (checkIn) {
    for (const t of r.tickets) {
      await db.rpc("check_in", { p_ticket_no: t.ticket_no, p_event_id: eventId, p_device: "Abendkasse", p_user: userId, p_raw: "Abendkasse" });
    }
  }
  if (mail && r.customers.email !== WALK_IN) await sendConfirmation(orderId);
  return r.tickets.map((t) => ({ ticket_no: t.ticket_no, category: t.ticket_categories.name })).sort((a, b) => a.ticket_no.localeCompare(b.ticket_no));
}

/** Verkauf buchen. Bar: sofort bezahlt. Karte: wartet auf Terminal. Online: Zahlungslink + QR für das Handy des Gastes. */
export async function sell(input: SaleInput): Promise<SaleResult> {
  const p = SaleInput.safeParse(input);
  if (!p.success) return { ok: false, error: "Ungültige Eingabe." };
  const b = p.data;
  const { staff, shift } = await myShift(b.shiftId);
  if (shift.closed_at) return { ok: false, error: friendlyError("SHIFT_CLOSED") };
  const email = b.email && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(b.email) ? b.email.toLowerCase() : null;
  if (b.email && !email) return { ok: false, error: friendlyError("INVALID_EMAIL") };
  const name = [b.firstName, b.lastName].filter(Boolean).join(" ").trim();
  const db = adminDb();
  const { data, error } = await db.rpc("pos_sale", {
    p: {
      shift_id: shift.id, user_id: staff.userId, method: b.method, cash_given_cents: b.cashGivenCents ?? null, items: b.items,
      discount_code: b.discountCode || null,
      customer: email ? { email, first_name: b.firstName || null, last_name: b.lastName || null } : null,
      holder_name: !email && name ? name : null,
    },
  });
  if (error) return { ok: false, error: friendlyError(error.message) };
  const r = data as { order_id: string; order_no: string; access_token: string; total_cents: number; status: string };
  const base = { ok: true as const, orderId: r.order_id, orderNo: r.order_no, status: r.status, totalCents: r.total_cents, token: r.access_token };
  revalidatePath("/kasse");

  if (r.status === "paid") {
    const tickets = await afterPaid(r.order_id, b.eventId, b.checkIn, staff.userId);
    const change = b.method === "bar" && b.cashGivenCents ? Math.max(0, b.cashGivenCents - r.total_cents) : undefined;
    return { ...base, changeCents: change, tickets };
  }
  if (b.method === "online") {
    try {
      const { data: o } = await db.from("orders").select("areas(name), order_items(name, quantity, unit_price_cents)").eq("id", r.order_id).single();
      const oo = o as unknown as { areas: { name: string }; order_items: { name: string; quantity: number; unit_price_cents: number }[] };
      const pay = await beginPayment({
        id: r.order_id, order_no: r.order_no, access_token: r.access_token, total_cents: r.total_cents,
        area_name: oo.areas.name, email: email ?? WALK_IN, lines: oo.order_items,
      }, [r.order_id]);
      const url = pay.redirectUrl.startsWith("/") ? siteUrl() + pay.redirectUrl : pay.redirectUrl;
      const qr = await QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M" });
      return { ...base, payUrl: url, payQr: qr };
    } catch (e) {
      console.error("[kasse] Online-Zahlung", e);
      await db.rpc("release_order", { p_order_id: r.order_id, p_status: "cancelled" });
      return { ok: false, error: "Online-Zahlung konnte nicht gestartet werden. Bitte bar oder mit Karte kassieren." };
    }
  }
  return base; // Karte: wartet auf Bestätigung vom Terminal
}

/** Kartenzahlung bestätigen (Terminal hat „Zahlung erfolgreich“ gezeigt). */
export async function confirmCard(orderId: string, eventId: string, checkIn: boolean, terminalRef?: string): Promise<SaleResult> {
  const { staff, o } = await orderInMyArea(orderId);
  if (o.status !== "pending" && o.status !== "paid") return { ok: false, error: "Diese Zahlung wurde bereits abgebrochen." };
  const { data, error } = await adminDb().rpc("finalize_order", { p_order_id: o.id, p_provider: "kasse", p_method: "karte", p_ref: terminalRef?.slice(0, 60) || `TERMINAL-${Date.now()}` });
  if (error) return { ok: false, error: friendlyError(error.message) };
  const tickets = await afterPaid(o.id, eventId, checkIn, staff.userId, !(data as { already?: boolean })?.already);
  revalidatePath("/kasse");
  return { ok: true, orderId: o.id, orderNo: "", status: "paid", totalCents: o.total_cents, token: o.access_token, tickets };
}

/** Stand einer offenen Zahlung (für Online/QR). Bei „bezahlt“ werden ggf. Tickets entwertet. */
export async function saleStatus(orderId: string, eventId: string, checkIn: boolean): Promise<SaleResult> {
  const { staff, o } = await orderInMyArea(orderId);
  if (o.status !== "paid") return { ok: true, orderId, orderNo: "", status: o.status, totalCents: o.total_cents, token: o.access_token };
  const tickets = await afterPaid(o.id, eventId, checkIn, staff.userId, false).catch(() => []);
  revalidatePath("/kasse");
  return { ok: true, orderId, orderNo: "", status: "paid", totalCents: o.total_cents, token: o.access_token, tickets };
}

/** Offene Zahlung abbrechen (Gast zahlt doch nicht): Kontingent wird sofort wieder frei. */
export async function cancelPending(orderId: string) {
  const { o } = await orderInMyArea(orderId);
  await abortPayment(o.id);
  revalidatePath("/kasse");
}

export async function cancelPendingForm(f: FormData) { await cancelPending(String(f.get("order_id"))); }

/** Kassenverkauf stornieren: Tickets ungültig. Bargeld/Karte wird vor Ort zurückgegeben, Online-Zahlungen erstattet Stripe. */
export async function refundSale(f: FormData) {
  const staff = await requirePerm("pos.refund");
  const { o } = await orderInMyArea(String(f.get("order_id")));
  if (o.status !== "paid") return;
  const db = adminDb();
  const viaStripe = await refundPayment(o, o.total_cents - o.refunded_cents); // online bezahlt: Geld geht automatisch zurück
  await db.rpc("cancel_paid_order", { p_order_id: o.id });
  await db.from("orders").update({ refunded_at: new Date().toISOString(), refunded_by: staff.userId, ...(viaStripe ? { refunded_cents: o.total_cents } : {}) }).eq("id", o.id);
  revalidatePath("/kasse");
  revalidatePath("/admin/kasse");
}
