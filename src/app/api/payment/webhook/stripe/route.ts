import { NextResponse } from "next/server";
import { verifyStripeSignature } from "@/lib/payments";
import { finalizeAndNotify, releaseCheckout } from "@/lib/orders";

// In Stripe als Webhook-Endpunkt eintragen: https://<domain>/api/payment/webhook/stripe
// Ereignisse: checkout.session.completed, checkout.session.async_payment_succeeded, checkout.session.expired, checkout.session.async_payment_failed
export async function POST(req: Request) {
  const payload = await req.text();
  if (!verifyStripeSignature(payload, req.headers.get("stripe-signature"))) {
    return NextResponse.json({ error: "invalid signature" }, { status: 400 });
  }
  const event = JSON.parse(payload) as { type: string; data: { object: { id: string; payment_status?: string; payment_intent?: string; metadata?: { order_id?: string }; payment_method_types?: string[] } } };
  const s = event.data.object;
  const orderId = s.metadata?.order_id;
  if (!orderId) return NextResponse.json({ ok: true });

  if ((event.type === "checkout.session.completed" && s.payment_status === "paid") || event.type === "checkout.session.async_payment_succeeded") {
    await finalizeAndNotify(orderId, "stripe", s.payment_method_types?.[0] ?? null, s.payment_intent ?? s.id);
  } else if (event.type === "checkout.session.expired" || event.type === "checkout.session.async_payment_failed") {
    await releaseCheckout(orderId, "expired");
  }
  return NextResponse.json({ ok: true });
}
