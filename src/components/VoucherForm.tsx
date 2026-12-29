"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Mail, Printer, ShoppingBag, Truck } from "lucide-react";
import { addToCart, VOUCHER_SHIPPING_CENTS } from "@/lib/cart";
import { eur } from "@/lib/format";
import type { VoucherDelivery } from "@/lib/types";
import { HOUSE_NAMES, VOUCHER_DELIVERY, VOUCHER_DESIGNS, designOf } from "@/lib/voucherDesigns";
import { VoucherCard } from "./VoucherCard";

const AMOUNTS = [1000, 2500, 5000, 10000];
const DEL_ICON = { email: Mail, print: Printer, post: Truck };

/** Gutscheine gelten in allen Häusern. Verkauft (und abgerechnet) wird er über das Haus, von dessen Seite man kommt, sonst über Bremer Tor. */
export function VoucherForm({ areas, initialSlug }: { areas: { id: string; name: string; slug: string; accent: string; seller: boolean }[]; initialSlug?: string }) {
  const router = useRouter();
  const issuer = areas.find((a) => a.slug === initialSlug && a.seller) ?? areas.find((a) => a.slug === "bremer-tor") ?? areas[0];
  const [design, setDesign] = useState<string>("classic");
  const [amount, setAmount] = useState(5000);
  const [custom, setCustom] = useState("");
  const [name, setName] = useState("");
  const [msg, setMsg] = useState("");
  const [delivery, setDelivery] = useState<VoucherDelivery>("email");
  const [ship, setShip] = useState({ name: "", street: "", zip: "", city: "" });
  const card = useRef<HTMLDivElement>(null);
  const cents = custom ? Math.round(Number(custom.replace(",", ".")) * 100) : amount;
  const validAmount = Number.isFinite(cents) && cents >= 500 && cents <= 100000;
  const validShip = delivery !== "post" || (ship.name.trim() && ship.street.trim() && /^\d{5}$/.test(ship.zip.trim()) && ship.city.trim());
  const valid = validAmount && !!validShip;
  const d = designOf(design);

  const add = () => {
    addToCart(issuer.id, "Gutscheine", [{
      type: "voucher", area_id: issuer.id, amount_cents: cents, quantity: 1, unit_cents: cents,
      label: `Gutschein „${d.name}“ über ${eur(cents)} · ${VOUCHER_DELIVERY[delivery].name}`,
      recipient_name: name || undefined, message: msg || undefined, design, delivery,
      ship_to: delivery === "post" ? { name: ship.name.trim(), street: ship.street.trim(), zip: ship.zip.trim(), city: ship.city.trim() } : undefined,
    }]);
    router.push("/warenkorb");
  };
  // 3D-Neigung der Vorschaukarte
  const tilt = (e: React.PointerEvent) => {
    const el = card.current; if (!el || e.pointerType !== "mouse") return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
    el.style.setProperty("--rx", `${-y * 14}deg`); el.style.setProperty("--ry", `${x * 18}deg`);
    el.style.setProperty("--gx", `${(x + 0.5) * 100}%`); el.style.setProperty("--gy", `${(y + 0.5) * 100}%`);
  };
  const reset = () => { const el = card.current; if (!el) return; el.style.setProperty("--rx", "0deg"); el.style.setProperty("--ry", "0deg"); };

  return (
    <div className="vx" style={{ ["--accent" as string]: d.accent }}>
      <div className="vx-preview" onPointerMove={tilt} onPointerLeave={reset}>
        <VoucherCard design={design} cents={validAmount ? cents : null} name={name} message={msg} cardRef={card} shine />
        <p className="dim vx-hint">Gilt in allen Häusern: {HOUSE_NAMES.join(", ")}. 3 Jahre gültig, Restguthaben bleibt erhalten.</p>
      </div>

      <div className="vx-form card pad stack">
        <div className="vx-step"><span>1</span>Design wählen</div>
        <div className="vx-designs" role="radiogroup" aria-label="Design">
          {VOUCHER_DESIGNS.map((x) => (
            <button key={x.id} type="button" role="radio" aria-checked={x.id === design} className={`vx-design ${x.id === design ? "on" : ""}`} onClick={() => setDesign(x.id)}>
              <span className={`vx-swatch vd-${x.id}`} style={{ ["--accent" as string]: x.accent }}><span className="vd-deco" /></span>
              <b>{x.name}</b>{x.id === design && <Check size={14} className="vx-check" />}
            </button>
          ))}
        </div>
        <div className="vx-step"><span>2</span>Welcher Betrag?</div>
        <div className="vx-amounts">
          {AMOUNTS.map((a) => (
            <button key={a} type="button" className={`vx-amt ${!custom && amount === a ? "on" : ""}`} onClick={() => { setAmount(a); setCustom(""); }}>{eur(a).replace(",00", "")}</button>
          ))}
          <label className={`vx-amt vx-custom ${custom ? "on" : ""}`}><input inputMode="decimal" value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="Eigener" aria-label="Eigener Betrag in Euro" /><span>€</span></label>
        </div>
        {custom && !validAmount && <p className="dim" style={{ fontSize: ".8rem" }}>Zwischen 5 und 1.000 €.</p>}
        <div className="vx-step"><span>3</span>Persönlich machen (optional)</div>
        <div className="grid2">
          <label className="field"><span>Für</span><input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="z. B. Anna" /></label>
          <label className="field"><span>Grußtext</span><input value={msg} maxLength={300} onChange={(e) => setMsg(e.target.value)} placeholder="Alles Gute!" /></label>
        </div>
        <div className="vx-step"><span>4</span>Wie soll er ankommen?</div>
        <div className="vx-deliv" role="radiogroup" aria-label="Versand">
          {(Object.keys(VOUCHER_DELIVERY) as VoucherDelivery[]).map((k) => {
            const I = DEL_ICON[k];
            return (
              <button key={k} type="button" role="radio" aria-checked={k === delivery} className={`vx-del ${k === delivery ? "on" : ""}`} onClick={() => setDelivery(k)}>
                <I size={20} /><b>{VOUCHER_DELIVERY[k].name}</b><small>{VOUCHER_DELIVERY[k].note}</small>
                <em>{k === "post" ? `+ ${eur(VOUCHER_SHIPPING_CENTS)}` : "kostenlos"}</em>
              </button>
            );
          })}
        </div>
        {delivery === "post" && (
          <div className="stack" style={{ gap: 10 }}>
            <p className="dim" style={{ fontSize: ".84rem" }}>Wohin schicken wir die Karte? Gern direkt an die beschenkte Person.</p>
            <div className="grid2">
              <label className="field"><span>Name *</span><input value={ship.name} maxLength={80} autoComplete="name" onChange={(e) => setShip({ ...ship, name: e.target.value })} /></label>
              <label className="field"><span>Straße und Hausnummer *</span><input value={ship.street} maxLength={120} autoComplete="street-address" onChange={(e) => setShip({ ...ship, street: e.target.value })} /></label>
              <label className="field"><span>PLZ *</span><input value={ship.zip} maxLength={5} inputMode="numeric" autoComplete="postal-code" onChange={(e) => setShip({ ...ship, zip: e.target.value })} /></label>
              <label className="field"><span>Ort *</span><input value={ship.city} maxLength={80} autoComplete="address-level2" onChange={(e) => setShip({ ...ship, city: e.target.value })} /></label>
            </div>
          </div>
        )}
        <button className="btn pri vx-buy" type="button" disabled={!valid} onClick={add}>
          <ShoppingBag size={18} />{!validAmount ? "Betrag wählen" : !validShip ? "Adresse ergänzen" : `Gutschein über ${eur(cents)} in den Warenkorb`}
        </button>
      </div>
    </div>
  );
}
