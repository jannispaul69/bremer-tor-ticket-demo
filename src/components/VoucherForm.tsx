"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ShoppingBag } from "lucide-react";
import { addToCart } from "@/lib/cart";
import { eur } from "@/lib/format";

const AMOUNTS = [1000, 2500, 5000, 10000];

export function VoucherForm({ areas, initialSlug }: { areas: { id: string; name: string; slug: string; accent: string }[]; initialSlug?: string }) {
  const router = useRouter();
  const [areaId, setAreaId] = useState(areas.find((a) => a.slug === initialSlug)?.id ?? areas[0]?.id);
  const [amount, setAmount] = useState(5000);
  const [custom, setCustom] = useState("");
  const [name, setName] = useState("");
  const [msg, setMsg] = useState("");
  const [conflict, setConflict] = useState(false);
  const card = useRef<HTMLDivElement>(null);
  const area = areas.find((a) => a.id === areaId)!;
  const cents = custom ? Math.round(Number(custom.replace(",", ".")) * 100) : amount;
  const valid = Number.isFinite(cents) && cents >= 500 && cents <= 100000;

  const add = (replace = false) => {
    const ok = addToCart(area.id, area.name, [{ type: "voucher", area_id: area.id, amount_cents: cents, quantity: 1, label: `Gutschein ${area.name} über ${eur(cents)}`, unit_cents: cents, recipient_name: name || undefined, message: msg || undefined }], replace);
    if (!ok) { setConflict(true); return; }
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
    <div className="vx" style={{ ["--accent" as string]: area.accent }}>
      <div className="vx-preview" onPointerMove={tilt} onPointerLeave={reset}>
        <div className="vx-card" ref={card}>
          <div className="vx-shine" />
          <div className="vx-top"><span className="vx-brand">{area.name}</span><span className="vx-label">Gutschein</span></div>
          <div>
            <div className="vx-val num">{valid ? eur(cents) : "–"}</div>
            <div className="vx-for">{name ? `für ${name}` : "Wertgutschein"}</div>
            {msg && <div className="vx-msg">„{msg}“</div>}
          </div>
          <div className="vx-bottom"><span className="mono">BTT-••••-••••</span><span>3 Jahre gültig</span></div>
        </div>
        <p className="dim vx-hint">Vorschau: So sieht der Gutschein aus, den ihr per E-Mail bekommt.</p>
      </div>

      <div className="vx-form card pad stack">
        <div className="vx-step"><span>1</span>Für welches Haus?</div>
        <div className="vx-areas" role="radiogroup" aria-label="Haus">
          {areas.map((a) => (
            <button key={a.id} type="button" role="radio" aria-checked={a.id === areaId} className={`vx-opt ${a.id === areaId ? "on" : ""}`} style={{ ["--c" as string]: a.accent }} onClick={() => setAreaId(a.id)}>
              <i className="dot" style={{ background: a.accent }} />{a.name}{a.id === areaId && <Check size={16} className="vx-check" />}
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
        {custom && !valid && <p className="dim" style={{ fontSize: ".8rem" }}>Zwischen 5 und 1.000 €.</p>}
        <div className="vx-step"><span>3</span>Persönlich machen (optional)</div>
        <div className="grid2">
          <label className="field"><span>Für</span><input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="z. B. Anna" /></label>
          <label className="field"><span>Grußtext</span><input value={msg} maxLength={300} onChange={(e) => setMsg(e.target.value)} placeholder="Alles Gute!" /></label>
        </div>
        {conflict ? (
          <div className="notice stack"><span>Im Warenkorb liegt schon etwas von einem anderen Haus.</span>
            <div className="row"><a className="btn sm" href="/warenkorb">Erst das bezahlen</a><button className="btn sm pri" type="button" onClick={() => add(true)}>Warenkorb leeren und Gutschein nehmen</button></div></div>
        ) : (
          <button className="btn pri vx-buy" type="button" disabled={!valid} onClick={() => add()}><ShoppingBag size={18} />{valid ? `Gutschein über ${eur(cents)} in den Warenkorb` : "Betrag wählen"}</button>
        )}
      </div>
    </div>
  );
}
