import "server-only";
import { checkoutParams, methodLabel, type MethodDetails, type StripeOrder } from "./stripe-core";

// Stripe über die REST-Schnittstelle, ohne SDK. Die Version ist fest, damit Stripe-Umstellungen den Shop nicht verändern.
const VERSION = "2026-12-16.endive";
const base = () => process.env.STRIPE_API_BASE || "https://api.stripe.com"; // nur für lokale Tests überschrieben

export type StripeSession = {
  id: string; url: string | null; status: "open" | "complete" | "expired"; payment_status: "paid" | "unpaid" | "no_payment_required";
  amount_total: number | null; payment_intent: string | null; metadata?: { order_id?: string } | null;
};

export class StripeError extends Error {}

export async function stripe<T>(method: "GET" | "POST", path: string, body?: URLSearchParams, idempotencyKey?: string): Promise<T> {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new StripeError("STRIPE_SECRET_KEY fehlt.");
  const res = await fetch(`${base()}/v1/${path}`, {
    method, body, cache: "no-store", signal: AbortSignal.timeout(15_000),
    headers: {
      Authorization: `Bearer ${key}`, "Stripe-Version": VERSION,
      ...(body ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
      ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
    },
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json) throw new StripeError(json?.error?.message || `Stripe antwortet mit ${res.status}`);
  return json as T;
}

export const createSession = (o: StripeOrder, site: string) =>
  stripe<StripeSession>("POST", "checkout/sessions", checkoutParams(o, site), `checkout-${o.id}`);

export const getSession = (id: string) => stripe<StripeSession>("GET", `checkout/sessions/${encodeURIComponent(id)}`);

/** Zahlungsseite schließen. true = es kann nicht mehr bezahlt werden, false = bereits bezahlt oder in Bearbeitung. */
export async function closeSession(id: string): Promise<boolean> {
  try {
    await stripe("POST", `checkout/sessions/${encodeURIComponent(id)}/expire`, new URLSearchParams());
    return true;
  } catch {
    return (await getSession(id)).status === "expired"; // schon abgelaufen ist auch gut
  }
}

/** Tatsächlich genutzte Zahlart. Ein Fehler hier darf die Ticketausgabe nicht verhindern. */
export async function paymentMethodOf(paymentIntent: string | null): Promise<string | null> {
  if (!paymentIntent) return null;
  try {
    const pi = await stripe<{ latest_charge?: { payment_method_details?: MethodDetails } | null }>("GET", `payment_intents/${encodeURIComponent(paymentIntent)}?expand[]=latest_charge`);
    return methodLabel(pi.latest_charge?.payment_method_details);
  } catch (e) {
    console.error("[stripe] Zahlart nicht lesbar", (e as Error).message);
    return null;
  }
}

/**
 * Geld zurückzahlen. `alreadyRefunded` macht den Aufruf wiederholbar: Ein doppelter Klick erzeugt bei Stripe dieselbe Erstattung, keine zweite.
 */
export async function refund(o: { id: string; order_no: string; payment_ref: string }, cents: number, alreadyRefunded: number) {
  const b = new URLSearchParams({ payment_intent: o.payment_ref, amount: String(cents), "metadata[order_id]": o.id, "metadata[order_no]": o.order_no });
  const r = await stripe<{ id: string; status: string }>("POST", "refunds", b, `refund-${o.id}-${alreadyRefunded}-${cents}`);
  if (r.status === "failed" || r.status === "canceled") throw new StripeError("Stripe hat die Erstattung abgelehnt.");
  return r;
}

export type StripeStatus = {
  account?: { name: string; country: string; charges: boolean; payouts: boolean; due: number };
  methods?: string[]; webhook?: { url: string; missing: string[] } | null; error?: string;
};
export const WEBHOOK_EVENTS = ["checkout.session.completed", "checkout.session.expired", "checkout.session.async_payment_succeeded", "checkout.session.async_payment_failed"];

/** Für die Prüfseite in der Verwaltung: Stand des Kontos, aktive Zahlarten, Webhook. */
export async function stripeStatus(webhookUrl: string): Promise<StripeStatus> {
  try {
    type Acc = { country: string; charges_enabled: boolean; payouts_enabled: boolean; business_profile?: { name?: string | null } | null; settings?: { dashboard?: { display_name?: string | null } }; requirements?: { currently_due?: string[] } };
    type Cfg = { data: (Record<string, unknown> & { is_default?: boolean; active?: boolean })[] };
    type Hooks = { data: { url: string; status: string; enabled_events: string[] }[] };
    const [a, cfg, hooks] = await Promise.all([
      stripe<Acc>("GET", "account"), stripe<Cfg>("GET", "payment_method_configurations?limit=20"), stripe<Hooks>("GET", "webhook_endpoints?limit=100"),
    ]);
    const def = cfg.data.find((c) => c.is_default && c.active) ?? cfg.data[0] ?? {};
    const methods = Object.entries(def)
      .filter(([, v]) => (v as { available?: boolean; display_preference?: { value?: string } } | null)?.display_preference?.value === "on" && (v as { available?: boolean }).available)
      .map(([k]) => methodLabel({ type: k }) ?? k);
    const hook = hooks.data.find((h) => h.url === webhookUrl && h.status === "enabled");
    return {
      account: { name: a.business_profile?.name || a.settings?.dashboard?.display_name || "ohne Namen", country: a.country, charges: a.charges_enabled, payouts: a.payouts_enabled, due: a.requirements?.currently_due?.length ?? 0 },
      methods, webhook: hook ? { url: hook.url, missing: hook.enabled_events.includes("*") ? [] : WEBHOOK_EVENTS.filter((e) => !hook.enabled_events.includes(e)) } : null,
    };
  } catch (e) {
    return { error: (e as Error).message };
  }
}
