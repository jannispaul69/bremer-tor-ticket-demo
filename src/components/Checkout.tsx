"use client";
import { useState } from "react";
import Link from "next/link";
import { cartTotal, clearCart, itemKey, useCart, writeCart } from "@/lib/cart";
import { eur } from "@/lib/format";

export function Checkout() {
  const cart = useCart();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const total = cartTotal(cart);

  const setQty = (key: string, n: number) => {
    const items = cart.items.map((i) => (itemKey(i) === key ? { ...i, quantity: n } : i)).filter((i) => i.quantity > 0);
    writeCart({ ...cart, items, area_id: items.length ? cart.area_id : null, area_name: items.length ? cart.area_name : null });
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
          const { label: _l, unit_cents: _u, ...rest } = i; // eslint-disable-line @typescript-eslint/no-unused-vars
          if (rest.type === "ticket" || rest.type === "package") { const { event_id: _e, ...r } = rest; return r; } // eslint-disable-line @typescript-eslint/no-unused-vars
          return rest;
        }),
        discount_code: g("discount_code") || undefined, voucher_code: g("voucher_code") || undefined,
        accept_terms: f.get("terms") === "on" ? true : false,
      }),
    }).catch(() => null);
    const json = res ? await res.json().catch(() => ({})) : {};
    if (!res || !res.ok || !json.redirect) { setErr(json.error || "Verbindung fehlgeschlagen. Bitte erneut versuchen."); setBusy(false); return; }
    clearCart();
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
        <div className="card pad stack">
          <div className="row between"><h3>Deine Auswahl</h3><span className="chip">{cart.area_name}</span></div>
          {cart.items.map((i) => (
            <div className="prod" key={itemKey(i)}>
              <div className="grow"><b>{i.label}</b><div className="muted num">{eur(i.unit_cents)}{i.type === "voucher" && i.recipient_name ? ` · für ${i.recipient_name}` : ""}</div></div>
              <div className="stepper">
                <button type="button" aria-label="weniger" onClick={() => setQty(itemKey(i), i.quantity - 1)}>−</button>
                <span>{i.quantity}</span>
                <button type="button" aria-label="mehr" onClick={() => setQty(itemKey(i), i.quantity + 1)}>+</button>
              </div>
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
          <p className="dim" style={{ fontSize: ".82rem" }}>Die Tickets laufen zunächst auf deinen Namen. In „Mein Konto“ kannst du sie auf Begleitpersonen umschreiben.</p>
        </div>
      </div>
      <div className="sticky stack">
        <div className="card pad stack">
          <h3>Zusammenfassung</h3>
          <div className="sumline"><span>Zwischensumme</span><span className="num">{eur(total)}</span></div>
          <div className="sumline"><span>Vorverkaufsgebühr</span><span style={{ color: "var(--ok)", fontWeight: 600 }}>0,00 €</span></div>
          <div className="grid2">
            <label className="field"><span>Rabattcode</span><input name="discount_code" autoCapitalize="characters" /></label>
            <label className="field"><span>Gutscheincode</span><input name="voucher_code" autoCapitalize="characters" /></label>
          </div>
          <div className="sumline total"><span>Gesamt</span><span className="num">{eur(total)}</span></div>
          <p className="dim" style={{ fontSize: ".78rem" }}>Rabatt und Gutschein werden im nächsten Schritt verrechnet. Alle Preise inkl. MwSt.</p>
          <label className="check"><input type="checkbox" name="terms" required /> <span>Ich akzeptiere die <a href="/agb" target="_blank">AGB</a> und habe die <a href="/datenschutz" target="_blank">Datenschutzerklärung</a> gelesen. *</span></label>
          <label className="check"><input type="checkbox" name="optin" /> <span>Ja, ich möchte über neue Veranstaltungen dieses Hauses per E-Mail informiert werden (Newsletter, Bestätigung per Mail, jederzeit abbestellbar).</span></label>
          {err && <div className="notice bad">{err}</div>}
          <button className="btn pri block" disabled={busy}>{busy ? "Einen Moment …" : "Zahlungspflichtig bestellen"}</button>
        </div>
      </div>
    </form>
  );
}
