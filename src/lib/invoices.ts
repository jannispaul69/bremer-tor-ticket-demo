import "server-only";
import { adminDb } from "./supabase/admin";
import { isDemo } from "./mode";
import { noRealMoney } from "./payments";
import { computeCredit, computeInvoice, type InvoiceData, type RateSum, type Seller, type SourceItem, type VatRate } from "./invoice";

export type LegalEntity = Seller & { id: string; invoice_prefix: string; invoices_enabled: boolean };
export type Billing = { company: string; street: string; zip: string; city: string; vat_id?: string | null };
export type InvoiceRow = {
  id: string; entity_id: string; order_id: string; area_id: string; kind: "invoice" | "credit"; ref_id: string | null; invoice_no: string; issued_on: string;
  gross_cents: number; net_cents: number; tax_cents: number; data: InvoiceData; replaced_at: string | null; created_at: string;
};

export async function legalEntities(): Promise<LegalEntity[]> {
  const { data } = await adminDb().from("legal_entities").select("*").order("name");
  return (data ?? []) as LegalEntity[];
}
export async function entityByName(name: string | null | undefined): Promise<LegalEntity | null> {
  if (!name) return null;
  const { data } = await adminDb().from("legal_entities").select("*").eq("name", name).maybeSingle();
  return (data as LegalEntity) ?? null;
}
export async function invoicesForOrder(orderId: string): Promise<InvoiceRow[]> {
  const { data } = await adminDb().from("invoices").select("*").eq("order_id", orderId).order("created_at");
  return (data ?? []) as InvoiceRow[];
}

const berlinDay = (iso: string) => new Date(iso).toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
const sellerOf = (e: LegalEntity): Seller => ({
  name: e.name, street: e.street, zip: e.zip, city: e.city, vat_id: e.vat_id, tax_number: e.tax_number, managing_director: e.managing_director,
  register_court: e.register_court, register_no: e.register_no, email: e.email, phone: e.phone,
});

type OrderSrc = {
  id: string; order_no: string; status: string; area_id: string; paid_at: string | null; discount_cents: number; voucher_cents: number; total_cents: number;
  payment_provider: string | null; payment_method: string | null; shift_id: string | null; billing: Billing | null;
  areas: { name: string; legal_entity: string | null }; customers: { email: string; first_name: string | null; last_name: string | null };
  order_items: { kind: string; name: string; quantity: number; total_cents: number; event_id: string | null; addon_id: string | null; package_id: string | null; category_id: string | null }[];
};

async function buildData(orderId: string): Promise<{ order: OrderSrc; entity: LegalEntity; data: InvoiceData } | null> {
  const db = adminDb();
  const { data: raw } = await db.from("orders")
    .select("id, order_no, status, area_id, paid_at, discount_cents, voucher_cents, total_cents, payment_provider, payment_method, shift_id, billing, areas(name, legal_entity), customers(email, first_name, last_name), order_items(kind, name, quantity, total_cents, event_id, addon_id, package_id, category_id)")
    .eq("id", orderId).maybeSingle();
  if (!raw) return null;
  const o = raw as unknown as OrderSrc;
  const entity = await entityByName(o.areas.legal_entity);
  if (!entity) return null;
  const ids = (k: "event_id" | "addon_id" | "package_id" | "category_id") => [...new Set(o.order_items.map((i) => i[k]).filter(Boolean))] as string[];
  const load = async <T,>(table: string, cols: string, list: string[]) => (list.length ? (((await db.from(table).select(cols).in("id", list)).data ?? []) as unknown as T[]) : []);
  const [events, pkgs, cats] = await Promise.all([
    load<{ id: string; starts_at: string; vat_rate: VatRate }>("events", "id, starts_at, vat_rate", ids("event_id")),
    load<{ id: string; ticket_count: number; included_addon_ids: string[] }>("packages", "id, ticket_count, included_addon_ids", ids("package_id")),
    load<{ id: string; price_cents: number }>("ticket_categories", "id, price_cents", ids("category_id")),
  ]);
  const addons = await load<{ id: string; name: string; price_cents: number; vat_rate: VatRate }>("addons", "id, name, price_cents, vat_rate", [...new Set([...ids("addon_id"), ...pkgs.flatMap((p) => p.included_addon_ids ?? [])])]);
  const ev = (id: string | null) => events.find((e) => e.id === id);
  const items: SourceItem[] = o.order_items.map((i) => {
    const base = { kind: i.kind, name: i.name, quantity: i.quantity, total_cents: i.total_cents };
    if (i.kind === "ticket") return { ...base, vat_rate: ev(i.event_id)?.vat_rate ?? 19 };
    if (i.kind === "addon") return { ...base, vat_rate: addons.find((a) => a.id === i.addon_id)?.vat_rate ?? 19 };
    if (i.kind === "package") {
      const p = pkgs.find((x) => x.id === i.package_id);
      const rate = ev(i.event_id)?.vat_rate ?? 19;
      const n = p?.ticket_count ?? 1;
      const inc = addons.filter((a) => p?.included_addon_ids?.includes(a.id));
      return { ...base, vat_rate: rate, parts: [{ label: "Eintritt", rate, weight: (cats.find((c) => c.id === i.category_id)?.price_cents ?? 0) * n }, ...inc.map((a) => ({ label: a.name, rate: a.vat_rate, weight: a.price_cents * n }))] };
    }
    return { ...base, vat_rate: 19 }; // Versand, Anzahlung auf Tisch/Lounge
  });
  const name = [o.customers.first_name, o.customers.last_name].filter(Boolean).join(" ") || o.customers.email;
  const b = o.billing;
  return {
    order: o, entity,
    data: {
      ...computeInvoice(items, o.discount_cents), seller: sellerOf(entity),
      buyer: b ? { name: b.company, street: b.street, zip: b.zip, city: b.city, vat_id: b.vat_id ?? null, email: o.customers.email, company: true } : { name, email: o.customers.email, company: false },
      area: o.areas.name, order_no: o.order_no, paid_on: berlinDay(o.paid_at ?? new Date().toISOString()), payment_method: o.payment_method, voucher_cents: o.voucher_cents,
      service_dates: [...new Set(events.map((e) => berlinDay(e.starts_at)))].sort(),
    },
  };
}

/**
 * Rechnung zur bezahlten Bestellung ausstellen (mehrfacher Aufruf liefert dieselbe). Null, wenn keine Rechnung vorgesehen ist:
 * Firma noch nicht freigeschaltet, Testzahlung, Abendkasse (Kassenbeleg), nur Wertgutscheine oder kostenlos.
 * Wirft nie: Tickets und Bestätigung dürfen an der Rechnung nicht scheitern. Fehlende Rechnungen holt der nächste Aufruf nach.
 */
export async function ensureInvoice(orderId: string): Promise<string | null> {
  try {
    const b = await buildData(orderId);
    if (!b || b.order.status !== "paid" || b.order.shift_id || !b.entity.invoices_enabled || b.data.gross <= 0) return null;
    if (!isDemo() && (b.order.payment_provider === "test" || (b.order.payment_provider === "stripe" && noRealMoney()))) return null;
    const { data, error } = await adminDb().rpc("issue_invoice", {
      p_order_id: orderId, p_entity_id: b.entity.id, p_gross: b.data.gross, p_net: b.data.net, p_tax: b.data.tax, p_data: b.data,
    });
    if (error) throw new Error(error.message);
    return data as string;
  } catch (e) {
    console.error("[rechnung] konnte nicht ausgestellt werden", orderId, (e as Error).message);
    return null;
  }
}

/** Storno (amount = "rest") oder Teilstorno. Gibt false zurück, wenn es zur Bestellung keine offene Rechnung gibt. */
export async function creditInvoice(orderId: string, amount: number | "rest", reason: string, replace = false): Promise<boolean> {
  const all = await invoicesForOrder(orderId);
  const inv = all.find((i) => i.kind === "invoice" && !i.replaced_at);
  if (!inv) return false;
  const credits = all.filter((i) => i.ref_id === inv.id);
  const open = inv.gross_cents + credits.reduce((a, c) => a + c.gross_cents, 0);
  const amt = amount === "rest" ? open : Math.min(amount, open);
  if (amt <= 0) return false;
  const c = computeCredit(inv.data.rates, credits.flatMap((x) => x.data.rates as RateSum[]), amt);
  const data: InvoiceData = { ...inv.data, ...c, voucher_cents: 0, ref_no: inv.invoice_no, ref_date: inv.issued_on, reason, replaced: replace };
  const { error } = await adminDb().rpc("issue_credit", {
    p_invoice_id: inv.id, p_expected: open, p_gross: c.gross, p_net: c.net, p_tax: c.tax, p_data: data, p_replace: replace,
  });
  if (error) throw new Error(error.message);
  return true;
}

/** Beispielrechnung für die Prüfung durch den Steuerberater (keine Nummer, nichts wird gespeichert). */
export function sampleInvoice(e: LegalEntity): InvoiceRow {
  const items: SourceItem[] = [
    { kind: "ticket", name: "Beispielkonzert · Stehplatz", quantity: 4, total_cents: 10000, vat_rate: 7 },
    { kind: "ticket", name: "Beispielparty · Ticket", quantity: 10, total_cents: 15000, vat_rate: 19 },
    { kind: "addon", name: "Getränkemarken · Beispielparty", quantity: 10, total_cents: 5000, vat_rate: 19 },
  ];
  const t = computeInvoice(items, 3000);
  const today = berlinDay(new Date().toISOString());
  return {
    id: "muster", entity_id: e.id, order_id: "", area_id: "", kind: "invoice", ref_id: null, invoice_no: `${e.invoice_prefix}-${today.slice(0, 4)}-MUSTER`, issued_on: today,
    gross_cents: t.gross, net_cents: t.net, tax_cents: t.tax, replaced_at: null, created_at: new Date().toISOString(),
    data: { ...t, seller: sellerOf(e), buyer: { name: "Musterfirma GmbH", street: "Musterstraße 1", zip: "28195", city: "Bremen", vat_id: null, email: "rechnung@example.com", company: true },
      area: "Beispielhaus", order_no: "BTT-MUSTER", paid_on: today, service_dates: [`${Number(today.slice(0, 4)) + 1}-03-20`], payment_method: "Karte", voucher_cents: 5000 },
  };
}
