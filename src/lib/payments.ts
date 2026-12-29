import "server-only";
import { isDemo, siteUrl } from "@/lib/mode";
import { createSession } from "./stripe";
import { isTestKey, signatureOk, type StripeOrder } from "./stripe-core";

/**
 * Zahlungsanbieter sind austauschbar. Welcher genutzt wird, steht in PAYMENT_PROVIDER (ohne Angabe: Stripe, sobald ein Schlüssel da ist).
 *  - "test":   Testmodus. Es fließt kein Geld; eine Testseite bestätigt die Zahlung. Nur für Abnahme/Entwicklung.
 *  - "stripe": Stripe Checkout. Zahlarten (Karte, PayPal, Klarna, Apple/Google Pay) werden im Stripe-Dashboard eingeschaltet.
 *  - "mollie": vorbereitet, noch nicht umgesetzt.
 * Alle Häuser laufen über ein Stripe-Konto. Getrennte Konten je Firma (Hudson UG) wären eine Erweiterung.
 */
export type PaymentStart = { redirectUrl: string; ref: string | null };
export type OrderForPayment = StripeOrder;

export const paymentProvider = () => (process.env.PAYMENT_PROVIDER || (process.env.STRIPE_SECRET_KEY ? "stripe" : "test")) as "test" | "stripe" | "mollie";
/** Eingebaute Testzahlung ohne Anbieter. */
export const isTestMode = () => paymentProvider() === "test";
/** Es fließt kein echtes Geld: Testzahlung oder Stripe mit Testschlüssel. */
export const noRealMoney = () => isTestMode() || (paymentProvider() === "stripe" && isTestKey(process.env.STRIPE_SECRET_KEY));
/**
 * Kostenpflichtige Online-Käufe nur für angemeldete Mitarbeitende:
 *  - wenn CHECKOUT_LOCKED=1 gesetzt ist (Verkaufssperre), oder
 *  - solange Stripe mit Testschlüssel auf der echten Datenbank läuft. Sonst bekäme jeder mit einer Testkarte gültige Tickets.
 */
export const checkoutStaffOnly = () => process.env.CHECKOUT_LOCKED === "1" || (!isDemo() && !isTestMode() && noRealMoney());
export const LOCKED_MESSAGE = "Der Online-Verkauf startet in Kürze. Bitte versuche es später noch einmal.";

export async function startPayment(order: OrderForPayment): Promise<PaymentStart> {
  const provider = paymentProvider();
  if (provider === "test") return { redirectUrl: `/zahlung/test/${order.id}?t=${order.access_token}`, ref: null };
  if (provider === "stripe") {
    // Ohne Webhook-Geheimnis kämen Zahlungen an, ohne dass sicher Tickets ausgestellt werden: lieber gar nicht erst kassieren.
    if (!process.env.STRIPE_WEBHOOK_SECRET) throw new Error("STRIPE_WEBHOOK_SECRET fehlt.");
    const s = await createSession(order, siteUrl());
    if (!s.url) throw new Error("Stripe hat keine Zahlungsseite geliefert.");
    return { redirectUrl: s.url, ref: s.id };
  }
  throw new Error(`Zahlungsanbieter "${provider}" ist noch nicht angebunden.`);
}

export const verifyStripeSignature = (payload: string, header: string | null) => signatureOk(payload, header, process.env.STRIPE_WEBHOOK_SECRET);
