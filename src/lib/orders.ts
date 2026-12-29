import "server-only";
import { adminDb } from "./supabase/admin";
import { paymentProvider, startPayment, type OrderForPayment } from "./payments";
import { closeSession, getSession, paymentMethodOf, refund, type StripeSession } from "./stripe";
import { HOLD_MINUTES } from "./stripe-core";
import { orderConfirmationMail, sendMail } from "./email";
import { reservationForOrder, reservationMail } from "./tables";
import { ensureInvoice } from "./invoices";
import { legalMailHtml } from "./legalText";

/** Weitere offene Bestellungen desselben Einkaufs (Warenkorb mit mehreren Häusern, eine Zahlung). */
export async function checkoutSiblings(orderId: string) {
  const db = adminDb();
  const { data: o } = await db.from("orders").select("checkout_id").eq("id", orderId).maybeSingle();
  if (!o?.checkout_id) return [] as { id: string; status: string; total_cents: number }[];
  const { data } = await db.from("orders").select("id, status, total_cents").eq("checkout_id", o.checkout_id).neq("id", orderId);
  return (data ?? []) as { id: string; status: string; total_cents: number }[];
}

/** Zahlung verbuchen, Tickets ausstellen und Bestätigung senden, für alle Bestellungen des Einkaufs. Mehrfacher Aufruf ist unschädlich. */
export async function finalizeAndNotify(orderId: string, provider: string, method: string | null, ref: string | null) {
  const db = adminDb();
  const ids = [orderId, ...(await checkoutSiblings(orderId)).filter((s) => s.status === "pending" || s.status === "expired").map((s) => s.id)];
  let first: unknown = null;
  for (const id of ids) {
    const { data, error } = await db.rpc("finalize_order", { p_order_id: id, p_provider: provider, p_method: method, p_ref: ref });
    if (error) throw error;
    if (id === orderId) first = data;
    await ensureInvoice(id);
    if (!(data as { already?: boolean })?.already) await sendConfirmation(id);
  }
  return first;
}

/** Zahlung starten und an allen Bestellungen des Einkaufs vermerken. Die Plätze bleiben so lange reserviert, wie bezahlt werden kann. */
export async function beginPayment(order: OrderForPayment, orderIds: string[]) {
  const pay = await startPayment(order);
  const { error } = await adminDb().from("orders").update({
    payment_provider: paymentProvider(), payment_ref: pay.ref,
    ...(pay.ref ? { expires_at: new Date(Date.now() + HOLD_MINUTES * 60_000).toISOString() } : {}),
  }).in("id", orderIds);
  if (error) throw error;
  return pay;
}

/** Bezahlte Stripe-Sitzung verbuchen. Aufruf vom Webhook und von der Bestätigungsseite; mehrfach unschädlich. */
export async function settleStripeSession(s: StripeSession) {
  const orderId = s.metadata?.order_id;
  if (!orderId || s.payment_status !== "paid") return;
  const db = adminDb();
  const { data: o } = await db.from("orders").select("id, area_id, customer_id, status, total_cents").eq("id", orderId).maybeSingle();
  if (!o) { console.error("[stripe] Zahlung zu unbekannter Bestellung", orderId, s.id); return; }
  const all = [o as { id: string; status: string; total_cents: number }, ...(await checkoutSiblings(orderId))];
  const open = all.filter((x) => x.status === "pending" || x.status === "expired");
  if (!open.length) {
    // Bereits bezahlt oder erstattet: normale Wiederholung. Abgebrochen: Geld ist da, aber keine Bestellung mehr -> Team muss erstatten.
    if (o.status === "cancelled") await flagPayment(o, `Zahlung ${s.payment_intent ?? s.id} kam nach dem Abbruch an. Bitte in Stripe erstatten.`);
    return;
  }
  const due = open.reduce((n, x) => n + x.total_cents, 0);
  if (o.status !== "paid" && s.amount_total !== null && s.amount_total < due) {
    await flagPayment(o, `Zahlung ${s.payment_intent ?? s.id} über ${s.amount_total} Cent deckt den Betrag von ${due} Cent nicht. Bitte prüfen.`);
    return;
  }
  await finalizeAndNotify(open[0].id, "stripe", await paymentMethodOf(s.payment_intent), s.payment_intent ?? s.id);
}

async function flagPayment(o: { id: string; area_id?: string; customer_id?: string }, detail: string) {
  console.error("[stripe]", o.id, detail);
  const db = adminDb();
  const { data } = await db.from("admin_log").select("id").eq("order_id", o.id).eq("action", "payment_issue").limit(1);
  if (data?.length) return; // Stripe wiederholt Meldungen
  await db.from("admin_log").insert({ area_id: o.area_id ?? null, order_id: o.id, customer_id: o.customer_id ?? null, action: "payment_issue", detail, by_name: "Stripe" });
}

/** Direkt bei Stripe nachsehen, ob bezahlt wurde (falls der Webhook noch unterwegs ist). */
export async function syncStripePayment(orderId: string) {
  const { data: o } = await adminDb().from("orders").select("status, payment_provider, payment_ref").eq("id", orderId).maybeSingle();
  if (o?.status !== "pending" || o.payment_provider !== "stripe" || !o.payment_ref?.startsWith("cs_")) return false;
  const s = await getSession(o.payment_ref);
  if (s.payment_status !== "paid") return false;
  await settleStripeSession(s);
  return true;
}

/**
 * Offene Zahlung abbrechen: erst die Stripe-Seite schließen, dann Plätze freigeben. So kann niemand für verfallene Plätze bezahlen.
 * false = es wurde gerade bezahlt, nichts freigegeben.
 */
export async function abortPayment(orderId: string) {
  const { data: o } = await adminDb().from("orders").select("status, payment_provider, payment_ref").eq("id", orderId).maybeSingle();
  if (o?.status !== "pending") return o?.status !== "paid";
  if (o.payment_provider === "stripe" && o.payment_ref?.startsWith("cs_") && !(await closeSession(o.payment_ref))) {
    await syncStripePayment(orderId);
    return false;
  }
  await releaseCheckout(orderId, "cancelled");
  return true;
}

export type Refundable = { id: string; order_no: string; payment_provider: string | null; payment_ref: string | null; refunded_cents: number };
/** Läuft die Erstattung automatisch über Stripe? */
export const refundsViaStripe = (o: { payment_provider: string | null; payment_ref: string | null }) => o.payment_provider === "stripe" && !!o.payment_ref?.startsWith("pi_");
/** Geld über Stripe zurückzahlen. Bei anderen Zahlwegen passiert nichts (Rückgabe vor Ort oder per Überweisung). */
export async function refundPayment(o: Refundable, cents: number) {
  if (cents <= 0 || !refundsViaStripe(o)) return false;
  await refund({ id: o.id, order_no: o.order_no, payment_ref: o.payment_ref! }, cents, o.refunded_cents);
  return true;
}

/** Offene Bestellungen eines Einkaufs freigeben (Abbruch oder Ablauf der Zahlung). */
export async function releaseCheckout(orderId: string, status: "cancelled" | "expired") {
  const db = adminDb();
  const ids = [orderId, ...(await checkoutSiblings(orderId)).filter((s) => s.status === "pending").map((s) => s.id)];
  for (const id of ids) await db.rpc("release_order", { p_order_id: id, p_status: status });
}

/** Bestellmails, die am Versand gescheitert sind (z. B. Stundenlimit), bis zu 24 Stunden lang erneut senden. */
export async function retryFailedConfirmations() {
  const { data } = await adminDb().from("mail_log").select("ref_id, to_email, ok").eq("kind", "order")
    .gte("created_at", new Date(Date.now() - 864e5).toISOString()).order("created_at", { ascending: false }).limit(1000);
  const byMail = new Map<string, { ref: string; to: string; ok: boolean; tries: number }>();
  for (const m of (data ?? []) as { ref_id: string | null; to_email: string; ok: boolean }[]) {
    if (!m.ref_id) continue;
    const key = `${m.ref_id} ${m.to_email.toLowerCase()}`;
    const x = byMail.get(key) ?? { ref: m.ref_id, to: m.to_email, ok: false, tries: 0 };
    x.ok ||= m.ok; x.tries++;
    byMail.set(key, x);
  }
  let sent = 0;
  for (const m of [...byMail.values()].filter((x) => !x.ok && x.tries < 12).slice(0, 20)) {
    const r = await sendConfirmation(m.ref, m.to);
    if (r?.ok) sent++;
    else if (r?.temporary) break; // Versandweg gestört: nächster Lauf
  }
  return sent;
}

/** Bestätigung mit Ticket-Link senden. `to` überschreibt die Empfängeradresse (z. B. neue Adresse aus der Verwaltung). */
export async function sendConfirmation(orderId: string, to?: string) {
  const db = adminDb();
  await ensureInvoice(orderId);
  const { data: o } = await db.from("orders")
    .select("id, order_no, access_token, total_cents, voucher_cents, area_id, areas(name, legal_entity), customers(email, first_name), tickets(ticket_no, events(title, slug, starts_at), ticket_categories(name)), vouchers!vouchers_order_fk(code, initial_cents)")
    .eq("id", orderId).single();
  if (!o) return;
  const r = o as unknown as {
    id: string; order_no: string; access_token: string; total_cents: number; voucher_cents: number; area_id: string; areas: { name: string; legal_entity: string | null };
    customers: { email: string; first_name: string | null };
    tickets: { ticket_no: string; events: { title: string; slug: string; starts_at: string }; ticket_categories: { name: string } }[];
    vouchers: { code: string; initial_cents: number }[];
  };
  // Tischreservierung: eigene Bestätigung mit Tisch, Personen und Mindestverzehr
  const res = r.tickets.length === 0 && r.vouchers.length === 0 ? await reservationForOrder(r.id) : null;
  const legal = legalMailHtml({ seller: r.areas.legal_entity, vouchers: r.vouchers.length > 0, dated: r.tickets.length > 0 || !!res });
  const mail = res ? reservationMail(res, { legal, id: r.id, access_token: r.access_token, order_no: r.order_no, area_name: r.areas.name, first_name: r.customers.first_name }) : orderConfirmationMail({ legal,
    id: r.id, order_no: r.order_no, access_token: r.access_token, area_name: r.areas.name, first_name: r.customers.first_name,
    total_cents: r.total_cents + r.voucher_cents,
    tickets: r.tickets.map((t) => ({ ticket_no: t.ticket_no, event: t.events.title, event_slug: t.events.slug, starts_at: t.events.starts_at, category: t.ticket_categories.name })),
    vouchers: r.vouchers.map((v) => ({ code: v.code, amount_cents: v.initial_cents })),
  });
  const dest = to || r.customers.email;
  if (dest.endsWith(".invalid")) return; // Abendkasse ohne E-Mail
  return sendMail(dest, mail.subject, mail.html, { kind: "order", areaId: r.area_id, refId: r.id });
}

/** Bestellung für die Bestätigungsseite laden. Zugriff nur mit dem geheimen Link (access_token). */
export async function loadOrderForToken(orderId: string, token: string | undefined) {
  if (!token || !/^[0-9a-f-]{36}$/.test(orderId)) return null;
  const db = adminDb();
  const { data } = await db.from("orders")
    .select("*, areas(name, accent, logo_url, contact_email, legal_entity), customers(email, first_name, last_name), order_items(*), tickets(*, events(title, slug, starts_at, doors_at, venue, city, ticket_design), ticket_categories(name)), vouchers!vouchers_order_fk(code, initial_cents, balance_cents, status, recipient_name, message, expires_at, design, delivery, ship_to, shipped_at)")
    .eq("id", orderId).maybeSingle();
  if (!data || data.access_token !== token) return null;
  return data as OrderView;
}

export type TicketView = {
  id: string; ticket_no: string; holder_name: string; price_cents: number; addon_names: string[]; status: string; checked_in_at: string | null;
  events: { title: string; slug: string; starts_at: string; doors_at: string | null; venue: string | null; city: string | null; ticket_design?: string | null };
  ticket_categories: { name: string };
};
export type OrderView = {
  id: string; order_no: string; status: string; total_cents: number; subtotal_cents: number; discount_cents: number; voucher_cents: number;
  access_token: string; created_at: string; paid_at: string | null; payment_method: string | null; area_id: string;
  areas: { name: string; accent: string; logo_url: string | null; contact_email: string | null; legal_entity: string | null };
  customers: { email: string; first_name: string | null; last_name: string | null };
  order_items: { id: string; kind: string; name: string; quantity: number; unit_price_cents: number; total_cents: number }[];
  tickets: TicketView[];
  vouchers: { code: string; initial_cents: number; balance_cents: number; status: string; recipient_name: string | null; message: string | null; expires_at: string | null;
    design: string; delivery: "email" | "print" | "post"; ship_to: { name: string; street: string; zip: string; city: string } | null; shipped_at: string | null }[];
  checkout_id: string | null;
};
