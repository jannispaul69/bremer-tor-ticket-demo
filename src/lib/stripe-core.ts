import { createHmac, timingSafeEqual } from "node:crypto";

// Reine Stripe-Hilfsfunktionen ohne Netz und Datenbank (testbar mit node --test).

export type StripeOrder = {
  id: string; order_no: string; access_token: string; total_cents: number; area_name: string; email: string;
  lines: { name: string; quantity: number; unit_price_cents: number }[];
};

/** Stripe erlaubt frühestens 30 Minuten; 31 lassen Luft für Uhrabweichungen. */
export const SESSION_MINUTES = 31;
/** So lange bleiben die Plätze reserviert: länger als die Zahlungsseite gilt, sonst könnten sie währenddessen neu verkauft werden. */
export const HOLD_MINUTES = 35;

/** Zahlarten, die erst nach Tagen bestätigt werden. Für Tickets ungeeignet, deshalb immer ausgeblendet. */
export const DELAYED_METHODS = ["sepa_debit", "customer_balance", "pay_by_bank", "sofort"];

export function checkoutParams(o: StripeOrder, site: string, now = Date.now()): URLSearchParams {
  const b = new URLSearchParams();
  b.set("mode", "payment");
  if (!o.email.endsWith(".invalid")) b.set("customer_email", o.email); // Abendkasse ohne E-Mail
  b.set("client_reference_id", o.id);
  b.set("metadata[order_id]", o.id);
  b.set("payment_intent_data[metadata][order_id]", o.id);
  b.set("payment_intent_data[description]", `${o.area_name} · ${o.order_no}`.slice(0, 500));
  b.set("success_url", `${site}/bestellung/${o.id}?t=${o.access_token}&bezahlt=1`);
  b.set("cancel_url", `${site}/zahlung/abbruch/${o.id}?t=${o.access_token}`);
  b.set("locale", "de");
  b.set("expires_at", String(Math.floor(now / 1000) + SESSION_MINUTES * 60));
  DELAYED_METHODS.forEach((m, i) => b.set(`excluded_payment_method_types[${i}]`, m));
  // Rabatt/Gutschein sind bereits im Gesamtbetrag verrechnet -> eine Sammelposition, damit Stripe exakt den offenen Betrag kassiert
  b.set("line_items[0][quantity]", "1");
  b.set("line_items[0][price_data][currency]", "eur");
  b.set("line_items[0][price_data][unit_amount]", String(o.total_cents));
  b.set("line_items[0][price_data][product_data][name]", `Bestellung ${o.order_no} · ${o.area_name}`.slice(0, 250));
  b.set("line_items[0][price_data][product_data][description]", o.lines.map((l) => `${l.quantity}× ${l.name}`).join(", ").slice(0, 400));
  return b;
}

/** Prüft die Signatur eines Stripe-Webhooks (Header "Stripe-Signature"). */
export function signatureOk(payload: string, header: string | null, secret: string | undefined, now = Date.now(), toleranceSec = 300): boolean {
  if (!secret || !header) return false;
  const parts = header.split(",").map((p) => p.trim());
  const t = Number(parts.find((p) => p.startsWith("t="))?.slice(2));
  if (!t || Math.abs(now / 1000 - t) > toleranceSec) return false;
  const expected = Buffer.from(createHmac("sha256", secret).update(`${t}.${payload}`).digest("hex"));
  return parts.filter((p) => p.startsWith("v1=")).some((p) => {
    const a = Buffer.from(p.slice(3));
    return a.length === expected.length && timingSafeEqual(a, expected);
  });
}

const LABEL: Record<string, string> = {
  card: "Kreditkarte", paypal: "PayPal", klarna: "Klarna", link: "Link", revolut_pay: "Revolut Pay", amazon_pay: "Amazon Pay",
  wero: "Wero", eps: "EPS", ideal: "iDEAL", bancontact: "Bancontact", satispay: "Satispay", twint: "TWINT",
};
const WALLET: Record<string, string> = { apple_pay: "Apple Pay", google_pay: "Google Pay", samsung_pay: "Samsung Pay", link: "Link" };

export type MethodDetails = { type?: string; card?: { wallet?: { type?: string } | null } } | null | undefined;
/** Zahlart so, wie sie auf Beleg und in der Auswertung steht. */
export function methodLabel(d: MethodDetails): string | null {
  if (!d?.type) return null;
  const w = d.card?.wallet?.type;
  return (w && WALLET[w]) || LABEL[d.type] || d.type;
}

/** Testschlüssel (sk_test_/rk_test_): Es fließt kein Geld. */
export const isTestKey = (key: string | undefined) => /^(sk|rk)_test_/.test(key ?? "");
