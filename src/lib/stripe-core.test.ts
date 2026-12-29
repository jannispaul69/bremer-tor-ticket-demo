import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { checkoutParams, HOLD_MINUTES, isTestKey, methodLabel, SESSION_MINUTES, signatureOk } from "./stripe-core.ts";

const sign = (p: string, secret: string, t: number) => `t=${t},v1=${createHmac("sha256", secret).update(`${t}.${p}`).digest("hex")}`;

test("Webhook-Signatur: gültig, falsches Geheimnis, verändert, zu alt, ohne Geheimnis", () => {
  const now = 1_800_000_000_000, t = now / 1000, h = sign("{}", "whsec_a", t);
  assert.ok(signatureOk("{}", h, "whsec_a", now));
  assert.ok(!signatureOk("{}", h, "whsec_b", now));
  assert.ok(!signatureOk('{"x":1}', h, "whsec_a", now));
  assert.ok(!signatureOk("{}", h, "whsec_a", now + 301_000));
  assert.ok(!signatureOk("{}", h, undefined, now));
  assert.ok(!signatureOk("{}", null, "whsec_a", now));
});

test("Checkout: exakter Betrag, Reservierung überdauert die Zahlungsseite, keine verzögerten Zahlarten", () => {
  const o = { id: "o1", order_no: "BT-1", access_token: "tok", total_cents: 3490, area_name: "Hudson", email: "abendkasse@kasse.invalid", lines: [{ name: "VVK", quantity: 2, unit_price_cents: 1745 }] };
  const b = checkoutParams(o, "https://shop.test", 0);
  assert.equal(b.get("line_items[0][price_data][unit_amount]"), "3490");
  assert.equal(b.get("expires_at"), String(SESSION_MINUTES * 60));
  assert.ok(SESSION_MINUTES >= 30 && HOLD_MINUTES > SESSION_MINUTES);
  assert.equal(b.get("customer_email"), null);
  assert.equal(b.get("excluded_payment_method_types[0]"), "sepa_debit");
  assert.equal(b.get("cancel_url"), "https://shop.test/zahlung/abbruch/o1?t=tok");
});

test("Zahlart und Schlüsselart", () => {
  assert.equal(methodLabel({ type: "card", card: { wallet: { type: "apple_pay" } } }), "Apple Pay");
  assert.equal(methodLabel({ type: "card", card: { wallet: null } }), "Kreditkarte");
  assert.equal(methodLabel({ type: "paypal" }), "PayPal");
  assert.equal(methodLabel(null), null);
  assert.ok(isTestKey("sk_test_x") && isTestKey("rk_test_x") && !isTestKey("sk_live_x") && !isTestKey(undefined));
});
