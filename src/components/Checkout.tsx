"use client";
import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { cartGroups, cartShipping, cartTotal, clearCart, itemKey, useCart, writeCart, VOUCHER_SHIPPING_CENTS } from "@/lib/cart";
import { eur } from "@/lib/format";

export function Checkout() {
  const cart = useCart();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [company, setCompany] = useState(false);
  const hasVoucher = cart.items.some((i) => i.type === "voucher"), hasDated = cart.items.some((i) => i.type !== "voucher");
  const aborted = useSearchParams().has("abgebrochen");
  const total = cartTotal(cart);
  const shipping = cartShipping(cart);
  const groups = cartGroups(cart);

  const setQty = (key: string, n: number) => {
    const items = cart.items.map((i) => (itemKey(i) === key ? { ...i, quantity: n } : i)).filter((i) => i.quantity > 0);
    writeCart({ items });
  };

  async function submit(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    setErr(null); setBusy(true);
    const f = new FormData(ev.currentTarget);
    const g = (k: string) => String(f.get(k) ?? "").trim();
    const res = await fetch("/api/checkout", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        customer: { email: g("email"), first_name: g("first_name"), last_name: g("last_name"), phone: g("phone") || undefined, zip: g("zip") || undefined, city: g("city") || undefined, marketing_optin: f.get("optin") === "on" },
        items: cart.items.map((i) => {
          const { label: _l, unit_cents: _u, house_id: _h, house_name: _n, ...rest } = i; // eslint-disable-line @typescript-eslint/no-unused-vars
          if (rest.type === "ticket" || rest.type === "package") { const { event_id: _e, ...r } = rest; return r; } // eslint-disable-line @typescript-eslint/no-unused-vars
          return rest;
        }),
        billing: company ? { company: g("b_company"), street: g("b_street"), zip: g("b_zip"), city: g("b_city"), vat_id: g("b_vat") || undefined } : undefined,
        discount_code: g("discount_code") || undefined, voucher_code: g("voucher_code") || undefined,
        accept_terms: f.get("terms") === "on" ? true : false,
      }),
    }).catch(() => null);
    const json = res ? await res.json().catch(() => ({})) : {};
    if (!res || !res.ok || !json.redirect) { setErr(json.error || "Verbindung fehlgeschlagen. Bitte erneut versuchen."); setBusy(false); return; }
    // Bei einer Zahlung bleibt der Warenkorb, bis sie bestätigt ist (Leeren auf der Bestellseite). So geht beim Abbrechen nichts verloren.
    if (String(json.redirect).startsWith("/bestellung/")) clearCart();
    window.location.href = json.redirect;
  }

  if (!cart.items.length) {
    return (
      <div className="card pad stack" style={{ maxWidth: 560 }}>
        <h2>Dein Warenkorb ist leer</h2>
        <p className="muted">Such dir eine Veranstaltung aus oder verschenke einen Gutschein.</p>
        <div className="row"><Link href="/" className="btn pri">Veranstaltungen ansehen</Link><Link href="/gutscheine" className="btn">Gutscheine</Link></div>
      </div>
    );
  }

  return (
    <form className="detail" onSubmit={submit}>
      <div className="stack lg">
        <h1>Kasse</h1>
        {aborted && <div className="notice">Zahlung abgebrochen, es wurde nichts abgebucht. Deine Auswahl ist noch da.</div>}
        <div className="card pad stack">
          <div className="row between"><h3>Deine Auswahl</h3>{groups.length > 1 && <span className="chip">{groups.length} Häuser, eine Zahlung</span>}</div>
          {groups.map((g) => (
            <div key={g.id} className="stack" style={{ gap: 0 }}>
              {groups.length > 1 && g.name && <div className="label" style={{ marginTop: 6 }}>{g.name}</div>}
              {g.items.map((i) => (
                <div className="prod" key={itemKey(i)}>
                  <div className="grow"><b>{i.label}</b><div className="muted num">{eur(i.unit_cents)}{i.type === "voucher" && i.recipient_name ? ` · für ${i.recipient_name}` : ""}{i.type === "voucher" && i.ship_to ? ` · an ${i.ship_to.name}, ${i.ship_to.zip} ${i.ship_to.city}` : ""}</div></div>
                  <div className="stepper">
                    <button type="button" aria-label="weniger" onClick={() => setQty(itemKey(i), i.quantity - 1)}>−</button>
                    <span>{i.quantity}</span>
                    <button type="button" aria-label="mehr" onClick={() => setQty(itemKey(i), i.quantity + 1)}>+</button>
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
        <div className="card pad stack">
          <h3>Deine Daten</h3>
          <div className="grid2">
            <label className="field"><span>Vorname *</span><input name="first_name" required autoComplete="given-name" /></label>
            <label className="field"><span>Nachname *</span><input name="last_name" required autoComplete="family-name" /></label>
            <label className="field"><span>E-Mail *</span><input name="email" type="email" required autoComplete="email" /></label>
            <label className="field"><span>Telefon</span><input name="phone" type="tel" autoComplete="tel" /></label>
            <label className="field"><span>PLZ</span><input name="zip" autoComplete="postal-code" /></label>
            <label className="field"><span>Ort</span><input name="city" autoComplete="address-level2" /></label>
          </div>
          <label className="check"><input type="checkbox" checked={company} onChange={(e) => setCompany(e.target.checked)} /> <span>Ich brauche eine Rechnung auf eine Firma</span></label>
          {company && (
            <div className="grid2">
              <label className="field"><span>Firma *</span><input name="b_company" required maxLength={120} autoComplete="organization" /></label>
              <label className="field"><span>USt-IdNr.</span><input name="b_vat" maxLength={20} /></label>
              <label className="field"><span>Straße und Hausnummer *</span><input name="b_street" required maxLength={120} autoComplete="billing street-address" /></label>
              <label className="field"><span>PLZ *</span><input name="b_zip" required pattern="\d{5}" inputMode="numeric" autoComplete="billing postal-code" /></label>
              <label className="field"><span>Ort *</span><input name="b_city" required maxLength={80} autoComplete="billing address-level2" /></label>
            </div>
          )}
          <p className="dim" style={{ fontSize: ".82rem" }}>Die Tickets laufen zunächst auf deinen Namen. In „Mein Konto“ kannst du sie auf Begleitpersonen umschreiben.</p>
        </div>
      </div>
      <div className="sticky stack">
        <div className="card pad stack">
          <h3>Zusammenfassung</h3>
          <div className="sumline"><span>Zwischensumme</span><span className="num">{eur(total - shipping)}</span></div>
          {shipping > 0 && <div className="sumline"><span>Versand Gutscheinkarte{shipping > VOUCHER_SHIPPING_CENTS ? "n" : ""}</span><span className="num">{eur(shipping)}</span></div>}
          <div className="sumline"><span>Vorverkaufsgebühr</span><span style={{ color: "var(--ok)", fontWeight: 600 }}>0,00 €</span></div>
          <div className="grid2">
            <label className="field"><span>Rabattcode</span><input name="discount_code" autoCapitalize="characters" /></label>
            <label className="field"><span>Gutscheincode</span><input name="voucher_code" autoCapitalize="characters" /></label>
          </div>
          <div className="sumline total"><span>Gesamt</span><span className="num">{eur(total)}</span></div>
          <p className="dim" style={{ fontSize: ".78rem" }}>Rabatt und Gutschein werden im nächsten Schritt verrechnet. Alle Preise inkl. MwSt.</p>
          {hasDated && <p className="dim" style={{ fontSize: ".78rem" }}>Für Tickets und Extras zu einem festen Termin besteht kein Widerrufsrecht.</p>}
          {hasVoucher && <p className="dim" style={{ fontSize: ".78rem" }}>Gutscheine kannst du 14 Tage lang widerrufen: <a href="/widerruf#belehrung" target="_blank">Widerrufsbelehrung</a>.</p>}
          <label className="check"><input type="checkbox" name="terms" required /> <span>Ich akzeptiere die <a href="/agb" target="_blank">AGB</a> und habe die <a href="/datenschutz" target="_blank">Datenschutzerklärung</a> gelesen. *</span></label>
          <label className="check"><input type="checkbox" name="optin" /> <span>Ja, ich möchte über neue Veranstaltungen dieses Hauses per E-Mail informiert werden (Newsletter, Bestätigung per Mail, jederzeit abbestellbar).</span></label>
          {err && <div className="notice bad">{err}</div>}
          <button className="btn pri block" disabled={busy}>{busy ? "Einen Moment …" : "Zahlungspflichtig bestellen"}</button>
        </div>
      </div>
    </form>
  );
}
