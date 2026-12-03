import { siteUrl } from "@/lib/mode";
import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Zahlungsanbieter sind austauschbar. Welcher genutzt wird, steht in PAYMENT_PROVIDER.
 *  - "test":   Testmodus. Es fließt kein Geld; eine Testseite bestätigt die Zahlung. Nur für Abnahme/Entwicklung.
 *  - "stripe": Stripe Checkout (Karte, PayPal, Klarna, Apple/Google Pay, SEPA je nach Freischaltung im Stripe-Konto).
 *  - "mollie": vorbereitet, noch nicht umgesetzt (offene Entscheidung).
 * OFFEN: Gehören Bereiche zu verschiedenen Firmen, braucht jede Firma ihr eigenes Händlerkonto
 *        (z. B. Stripe Connect oder je Bereich eigener Schlüssel). Siehe README.
 */
export type PaymentStart = { redirectUrl: string };
export type OrderForPayment = {
  id: string; order_no: string; access_token: string; total_cents: number; area_name: string; email: string;
  lines: { name: string; quantity: number; unit_price_cents: number }[];
};

export const paymentProvider = () => (process.env.PAYMENT_PROVIDER || "test") as "test" | "stripe" | "mollie";
export const isTestMode = () => paymentProvider() === "test";

const site = siteUrl;

export async function startPayment(order: OrderForPayment): Promise<PaymentStart> {
  const provider = paymentProvider();
  if (provider === "test") {
    return { redirectUrl: `/zahlung/test/${order.id}?t=${order.access_token}` };
  }
  if (provider === "stripe") return startStripe(order);
  throw new Error(`Zahlungsanbieter "${provider}" ist noch nicht angebunden.`);
}

async function startStripe(order: OrderForPayment): Promise<PaymentStart> {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("STRIPE_SECRET_KEY fehlt.");
  const body = new URLSearchParams();
  body.set("mode", "payment");
  if (!order.email.endsWith(".invalid")) body.set("customer_email", order.email); // Abendkasse ohne E-Mail
  body.set("client_reference_id", order.id);
  body.set("metadata[order_id]", order.id);
  body.set("payment_intent_data[metadata][order_id]", order.id);
  body.set("payment_intent_data[description]", `${order.area_name} · ${order.order_no}`);
  body.set("success_url", `${site()}/bestellung/${order.id}?t=${order.access_token}&bezahlt=1`);
  body.set("cancel_url", `${site()}/warenkorb?abgebrochen=${order.id}`);
  body.set("locale", "de");
  body.set("expires_at", String(Math.floor(Date.now() / 1000) + 31 * 60));
  // Rabatt/Gutschein sind bereits im Gesamtbetrag verrechnet -> eine Sammelposition, damit Stripe exakt den offenen Betrag kassiert
  body.set("line_items[0][quantity]", "1");
  body.set("line_items[0][price_data][currency]", "eur");
  body.set("line_items[0][price_data][unit_amount]", String(order.total_cents));
  body.set("line_items[0][price_data][product_data][name]", `Bestellung ${order.order_no} · ${order.area_name}`);
  body.set("line_items[0][price_data][product_data][description]",
    order.lines.map((l) => `${l.quantity}× ${l.name}`).join(", ").slice(0, 400));
  const res = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/x-www-form-urlencoded", "Idempotency-Key": `checkout-${order.id}` },
    body,
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json?.error?.message || "Stripe-Fehler");
  return { redirectUrl: json.url };
}

/** Prüft die Stripe-Webhook-Signatur (Header "Stripe-Signature"). */
export function verifyStripeSignature(payload: string, header: string | null, toleranceSec = 300): boolean {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret || !header) return false;
  const parts = Object.fromEntries(header.split(",").map((p) => p.split("=") as [string, string]));
  const t = Number(parts.t);
  if (!t || Math.abs(Date.now() / 1000 - t) > toleranceSec) return false;
  const expected = createHmac("sha256", secret).update(`${t}.${payload}`).digest("hex");
  return header.split(",").filter((p) => p.startsWith("v1=")).some((p) => {
    const a = Buffer.from(p.slice(3)), b = Buffer.from(expected);
    return a.length === b.length && timingSafeEqual(a, b);
  });
}
