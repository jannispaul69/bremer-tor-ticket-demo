"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { adminDb } from "@/lib/supabase/admin";
import { canArea, requirePerm } from "@/lib/staff";
import { centsFromInput, eur } from "@/lib/format";
import { abortPayment, refundPayment, sendConfirmation } from "@/lib/orders";
import { closeSession as closePaymentPage } from "@/lib/stripe";
import { logAdmin } from "@/lib/adminlog";

type O = { id: string; area_id: string; customer_id: string; status: string; total_cents: number; refunded_cents: number; order_no: string; payment_provider: string | null; payment_ref: string | null };

async function guard(orderId: string) {
  const staff = await requirePerm("orders.edit");
  const { data } = await adminDb().from("orders").select("id, area_id, customer_id, status, total_cents, refunded_cents, order_no, payment_provider, payment_ref").eq("id", orderId).maybeSingle();
  if (!data || !canArea(staff, data.area_id)) throw new Error("Keine Berechtigung.");
  return { staff, o: data as O };
}

async function ticketGuard(ticketId: string) {
  const staff = await requirePerm("orders.edit");
  const { data } = await adminDb().from("tickets").select("id, ticket_no, holder_name, status, area_id, order_id, checked_in_at, orders(customer_id)").eq("id", ticketId).maybeSingle();
  if (!data || !canArea(staff, data.area_id)) throw new Error("Keine Berechtigung.");
  return { staff, t: data as unknown as { id: string; ticket_no: string; holder_name: string; status: string; area_id: string; order_id: string; checked_in_at: string | null; orders: { customer_id: string } } };
}

const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const back = (id: string, ok: string) => {
  revalidatePath(`/admin/bestellungen/${id}`);
  revalidatePath("/admin/bestellungen");
  redirect(`/admin/bestellungen/${id}?ok=${ok}`);
};
const fail = (id: string, msg: string) => redirect(`/admin/bestellungen/${id}?fehler=${encodeURIComponent(msg)}`);

export async function saveOrderNote(f: FormData) {
  const { staff, o } = await guard(s(f, "id"));
  const note = s(f, "note").slice(0, 4000) || null;
  await adminDb().from("orders").update({ internal_note: note }).eq("id", o.id);
  await logAdmin(staff, { area_id: o.area_id, order_id: o.id, customer_id: o.customer_id, action: "note", detail: note ? note.slice(0, 140) : "Notiz gelöscht" });
  back(o.id, "notiz");
}

export async function resendOrder(f: FormData) {
  const { staff, o } = await guard(s(f, "id"));
  const to = s(f, "email").toLowerCase();
  if (o.status !== "paid") fail(o.id, "Nur bezahlte Bestellungen haben Tickets zum Senden.");
  if (to && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) fail(o.id, "Bitte eine gültige E-Mail-Adresse eingeben.");
  const r = await sendConfirmation(o.id, to || undefined);
  if (r && !r.ok) fail(o.id, r.temporary ? "Der Versand klappt gerade nicht. Die Mail wird automatisch alle 10 Minuten erneut versucht." : "Die Mail wurde abgelehnt. Bitte die E-Mail-Adresse prüfen.");
  await logAdmin(staff, { area_id: o.area_id, order_id: o.id, customer_id: o.customer_id, action: "resend", detail: to ? `an ${to}` : null });
  back(o.id, "gesendet");
}

/** Bestellung komplett stornieren: alle Tickets und Gutscheine ungültig, Erstattungsbetrag wird vermerkt. */
export async function cancelOrder(f: FormData) {
  const { staff, o } = await guard(s(f, "id"));
  if (s(f, "confirm").toUpperCase() !== "STORNO") fail(o.id, "Zum Stornieren bitte STORNO eintippen.");
  if (o.status !== "paid") fail(o.id, "Nur bezahlte Bestellungen können storniert werden.");
  const db = adminDb();
  const raw = s(f, "amount");
  const amount = raw ? centsFromInput(raw) : o.total_cents - o.refunded_cents;
  if (!Number.isFinite(amount) || amount < 0 || amount > o.total_cents - o.refunded_cents) fail(o.id, "Erstattungsbetrag ist ungültig.");
  const viaStripe = await payBack(o, amount);
  await db.rpc("cancel_paid_order", { p_order_id: o.id });
  await db.from("orders").update({ refunded_cents: o.refunded_cents + amount }).eq("id", o.id);
  await logAdmin(staff, { area_id: o.area_id, order_id: o.id, customer_id: o.customer_id, action: "cancel", detail: [`Erstattung ${eur(amount)}${viaStripe ? " über Stripe" : ""}`, s(f, "reason")].filter(Boolean).join(" · ") });
  back(o.id, viaStripe ? "storniert-stripe" : "storniert");
}

/** Erst das Geld, dann die Bestellung: Lehnt Stripe ab, bleibt alles unverändert. */
async function payBack(o: O, cents: number) {
  try { return await refundPayment(o, cents); }
  catch (e) { return fail(o.id, "Erstattung über Stripe fehlgeschlagen, nichts geändert: " + (e as Error).message); }
}

/** Teil- oder Kulanzerstattung (bei Stripe automatisch ausgezahlt, sonst nur vermerkt), ohne Tickets zu stornieren. */
export async function recordRefund(f: FormData) {
  const { staff, o } = await guard(s(f, "id"));
  const amount = centsFromInput(f.get("amount"));
  const max = o.total_cents - o.refunded_cents;
  if (!Number.isFinite(amount) || amount <= 0) fail(o.id, "Bitte einen Betrag eingeben.");
  if (amount > max) fail(o.id, `Höchstens ${eur(max)} erstattbar.`);
  const viaStripe = await payBack(o, amount);
  await adminDb().from("orders").update({ refunded_cents: o.refunded_cents + amount }).eq("id", o.id);
  await logAdmin(staff, { area_id: o.area_id, order_id: o.id, customer_id: o.customer_id, action: "refund", detail: [eur(amount) + (viaStripe ? " über Stripe" : ""), s(f, "reason")].filter(Boolean).join(" · ") });
  back(o.id, viaStripe ? "erstattet-stripe" : "erstattet");
}

/** Offene oder abgelaufene Bestellung manuell als bezahlt verbuchen (z. B. Überweisung, Bar). Stellt die Tickets aus. */
export async function markPaid(f: FormData) {
  const { staff, o } = await guard(s(f, "id"));
  if (!["pending", "expired"].includes(o.status)) fail(o.id, "Die Bestellung ist nicht offen.");
  // Offene Stripe-Seite schließen, damit nicht doppelt bezahlt wird
  if (o.payment_ref?.startsWith("cs_") && o.status === "pending") {
    const closed = await closePaymentPage(o.payment_ref).catch(() => false);
    if (!closed) fail(o.id, "Diese Bestellung wird gerade online bezahlt. Bitte kurz warten und neu laden.");
  }
  const method = s(f, "method") || "Überweisung";
  const { error } = await adminDb().rpc("finalize_order", { p_order_id: o.id, p_provider: "manuell", p_method: method, p_ref: s(f, "ref") || null });
  if (error) fail(o.id, "Konnte nicht verbucht werden: " + error.message);
  if (f.get("notify") === "on") await sendConfirmation(o.id);
  await logAdmin(staff, { area_id: o.area_id, order_id: o.id, customer_id: o.customer_id, action: "paid", detail: [method, s(f, "ref")].filter(Boolean).join(" · ") });
  back(o.id, "bezahlt");
}

export async function cancelTicket(f: FormData) {
  const { staff, t } = await ticketGuard(s(f, "ticket_id"));
  await adminDb().rpc("cancel_ticket", { p_ticket_id: t.id });
  await logAdmin(staff, { area_id: t.area_id, order_id: t.order_id, customer_id: t.orders.customer_id, action: "ticket_cancel", detail: [t.ticket_no, s(f, "reason")].filter(Boolean).join(" · ") });
  back(t.order_id, "ticket");
}

export async function restoreTicket(f: FormData) {
  const { staff, t } = await ticketGuard(s(f, "ticket_id"));
  await adminDb().rpc("restore_ticket", { p_ticket_id: t.id });
  await logAdmin(staff, { area_id: t.area_id, order_id: t.order_id, customer_id: t.orders.customer_id, action: "ticket_restore", detail: t.ticket_no });
  back(t.order_id, "ticket");
}

export async function renameTicket(f: FormData) {
  const { staff, t } = await ticketGuard(s(f, "ticket_id"));
  const name = s(f, "name").slice(0, 120);
  if (name.length < 3) fail(t.order_id, "Bitte einen vollständigen Namen eingeben.");
  if (name === t.holder_name) back(t.order_id, "ticket");
  const db = adminDb();
  await db.from("ticket_transfers").insert({ ticket_id: t.id, from_name: t.holder_name, to_name: name, to_email: s(f, "email") || null, by_user: staff.userId });
  await db.from("tickets").update({ holder_name: name }).eq("id", t.id);
  await logAdmin(staff, { area_id: t.area_id, order_id: t.order_id, customer_id: t.orders.customer_id, action: "ticket_rename", detail: `${t.ticket_no}: ${t.holder_name} → ${name}` });
  back(t.order_id, "ticket");
}

export async function undoCheckIn(f: FormData) {
  const { staff, t } = await ticketGuard(s(f, "ticket_id"));
  if (!t.checked_in_at) back(t.order_id, "ticket");
  await adminDb().rpc("undo_check_in", { p_ticket_no: t.ticket_no, p_user: staff.userId });
  await logAdmin(staff, { area_id: t.area_id, order_id: t.order_id, customer_id: t.orders.customer_id, action: "checkin_undo", detail: t.ticket_no });
  back(t.order_id, "ticket");
}
