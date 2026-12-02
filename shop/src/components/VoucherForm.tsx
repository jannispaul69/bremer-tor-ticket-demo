"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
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
  const area = areas.find((a) => a.id === areaId)!;
  const cents = custom ? Math.round(Number(custom.replace(",", ".")) * 100) : amount;
  const valid = Number.isFinite(cents) && cents >= 500 && cents <= 100000;

  const add = (replace = false) => {
    const ok = addToCart(area.id, area.name, [{ type: "voucher", area_id: area.id, amount_cents: cents, quantity: 1, label: `Gutschein ${area.name} über ${eur(cents)}`, unit_cents: cents, recipient_name: name || undefined, message: msg || undefined }], replace);
    if (!ok) { setConflict(true); return; }
    router.push("/warenkorb");
  };

  return (
    <div className="stack lg">
      <div className="vcard" style={{ ["--accent" as string]: area.accent }}>
        <div className="row between"><b style={{ fontFamily: "var(--f-display)" }}>{area.name}</b><span className="label" style={{ color: "#fff" }}>Gutschein</span></div>
        <div><div className="vval num">{valid ? eur(cents) : "–"}</div>{name && <div style={{ marginTop: 4 }}>für {name}</div>}</div>
        <span className="mono" style={{ opacity: .7 }}>Code nach dem Kauf</span>
      </div>
      <div className="card pad stack">
        <label className="field"><span>Veranstalter</span>
          <select value={areaId} onChange={(e) => setAreaId(e.target.value)}>{areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
        </label>
        <div className="field"><span>Betrag</span>
          <div className="filters">
            {AMOUNTS.map((a) => <a key={a} href="#" onClick={(e) => { e.preventDefault(); setAmount(a); setCustom(""); }} className={!custom && amount === a ? "on" : ""}>{eur(a)}</a>)}
          </div>
        </div>
        <label className="field"><span>Oder eigener Betrag (5–1.000 €)</span><input inputMode="decimal" value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="z. B. 75" /></label>
        <div className="grid2">
          <label className="field"><span>Für (optional)</span><input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} /></label>
          <label className="field"><span>Grußtext (optional)</span><input value={msg} maxLength={300} onChange={(e) => setMsg(e.target.value)} /></label>
        </div>
        {conflict ? (
          <div className="notice stack"><span>Im Warenkorb liegt schon etwas von einem anderen Veranstalter.</span>
            <div className="row"><a className="btn sm" href="/warenkorb">Erst das bezahlen</a><button className="btn sm pri" type="button" onClick={() => add(true)}>Warenkorb leeren und Gutschein nehmen</button></div></div>
        ) : (
          <button className="btn pri" type="button" disabled={!valid} onClick={() => add()}>In den Warenkorb</button>
        )}
      </div>
    </div>
  );
}
