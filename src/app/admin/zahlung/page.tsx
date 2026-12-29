import { requirePerm } from "@/lib/staff";
import { siteUrl } from "@/lib/mode";
import { checkoutStaffOnly, isTestMode, noRealMoney, paymentProvider } from "@/lib/payments";
import { stripeStatus, WEBHOOK_EVENTS } from "@/lib/stripe";
import { CopyText } from "@/components/admin/CopyText";

export const dynamic = "force-dynamic";

function Row({ ok, title, children }: { ok: boolean; title: string; children: React.ReactNode }) {
  return (
    <div className="row between" style={{ alignItems: "flex-start", gap: 12 }}>
      <div className="stack" style={{ gap: 2 }}><b>{title}</b><span className="muted" style={{ fontSize: ".9rem", overflowWrap: "anywhere" }}>{children}</span></div>
      <span className={`chip ${ok ? "ok" : "warn"}`}>{ok ? "in Ordnung" : "offen"}</span>
    </div>
  );
}

export default async function PaymentAdmin() {
  await requirePerm("team");
  const hookPath = "/api/payment/webhook/stripe";
  const hookUrl = siteUrl() + hookPath;
  const hasKey = !!process.env.STRIPE_SECRET_KEY, hasHook = !!process.env.STRIPE_WEBHOOK_SECRET;
  const st = hasKey ? await stripeStatus(hookUrl) : null;
  const real = paymentProvider() === "stripe" && !noRealMoney();

  return (
    <>
      <div><h1>Zahlung</h1><div className="ad-scope">Stripe für alle Häuser</div></div>

      <section className="card pad stack">
        <h3>Aktueller Stand</h3>
        <p className={`notice ${real && !checkoutStaffOnly() ? "ok" : ""}`}>
          {isTestMode() ? "Testzahlung aktiv: Es fließt kein Geld, trotzdem werden gültige Tickets ausgestellt."
            : real ? "Echte Zahlungen über Stripe sind eingeschaltet." : "Stripe läuft mit Testschlüssel, es fließt kein Geld."}
          {checkoutStaffOnly() && " Kostenpflichtige Tickets können online nur angemeldete Mitarbeitende kaufen."}
        </p>
      </section>

      <section className="card pad stack">
        <h3>Prüfliste</h3>
        <Row ok={hasKey && !st?.error} title="Geheimer Schlüssel">
          {!hasKey ? <>In Vercel <code>STRIPE_SECRET_KEY</code> eintragen.</> : st?.error ? `Stripe meldet: ${st.error}` : noRealMoney() ? "Testschlüssel hinterlegt." : "Live-Schlüssel hinterlegt."}
        </Row>
        <Row ok={!!st?.account?.charges && !!st.account.payouts} title="Stripe-Konto freigeschaltet">
          {st?.account ? `${st.account.name} (${st.account.country}): Zahlungen ${st.account.charges ? "frei" : "gesperrt"}, Auszahlungen ${st.account.payouts ? "frei" : "gesperrt"}${st.account.due ? `, ${st.account.due} Angaben fehlen noch` : ""}` : "Wird geprüft, sobald der Schlüssel hinterlegt ist."}
        </Row>
        <Row ok={!!st?.methods?.length} title="Zahlarten">{st?.methods?.length ? st.methods.join(", ") : "In Stripe unter Einstellungen, Zahlungsmethoden einschalten."}</Row>
        <Row ok={!!st?.webhook && !st.webhook.missing.length} title="Webhook in Stripe">
          {st?.webhook ? (st.webhook.missing.length ? `Es fehlen Ereignisse: ${st.webhook.missing.join(", ")}` : "Angelegt, alle Ereignisse gewählt.") : `Noch kein Webhook für ${hookUrl}`}
        </Row>
        <Row ok={hasHook} title="Webhook-Geheimnis">{hasHook ? "Hinterlegt." : <>In Vercel <code>STRIPE_WEBHOOK_SECRET</code> eintragen.</>}</Row>
      </section>

      <section className="card pad stack">
        <h3>Angaben für den Webhook</h3>
        <p className="mono" style={{ fontSize: ".85rem", overflowWrap: "anywhere" }}>{hookUrl}</p>
        <div className="row"><CopyText path={hookPath} label="Adresse kopieren" /></div>
        <p className="muted" style={{ fontSize: ".9rem" }}>Ereignisse: {WEBHOOK_EVENTS.join(", ")}</p>
      </section>
    </>
  );
}
