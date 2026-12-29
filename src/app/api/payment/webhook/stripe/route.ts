import { NextResponse } from "next/server";
import { verifyStripeSignature } from "@/lib/payments";
import { releaseCheckout, settleStripeSession } from "@/lib/orders";
import type { StripeSession } from "@/lib/stripe";

// In Stripe als Webhook-Endpunkt eintragen: https://<domain>/api/payment/webhook/stripe
// Ereignisse: checkout.session.completed, checkout.session.async_payment_succeeded, checkout.session.expired, checkout.session.async_payment_failed
// Fehler ergeben Status 500: Stripe wiederholt die Meldung dann von selbst.
export async function POST(req: Request) {
  const payload = await req.text();
  if (!verifyStripeSignature(payload, req.headers.get("stripe-signature"))) {
    return NextResponse.json({ error: "invalid signature" }, { status: 400 });
  }
  const event = JSON.parse(payload) as { type: string; data: { object: StripeSession } };
  const s = event.data.object;
  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded":
      await settleStripeSession(s);
      break;
    case "checkout.session.expired":
    case "checkout.session.async_payment_failed":
      if (s.metadata?.order_id) await releaseCheckout(s.metadata.order_id, "expired");
      break;
  }
  return NextResponse.json({ ok: true });
}
