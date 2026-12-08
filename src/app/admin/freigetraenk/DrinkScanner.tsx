"use client";
import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { QrScan } from "@/components/QrScan";

const tokenOf = (text: string) => text.match(/\/freigetraenk\/([0-9a-f]{32})/)?.[1] ?? (/^[0-9a-f]{32}$/.test(text.trim()) ? text.trim() : null);

export function DrinkScanner() {
  const router = useRouter();
  const [msg, setMsg] = useState("");
  const [manual, setManual] = useState("");
  const go = useCallback((text: string) => {
    const t = tokenOf(text);
    if (!t) { setMsg("Das ist kein Freigetränk-Code."); return; }
    setMsg("");
    router.push(`/freigetraenk/${t}`);
  }, [router]);
  return (
    <>
      <QrScan onCode={go} hint="Der Gast zeigt die Freigetränk-Seite aus der Newsletter-Mail mit dem QR-Code." />
      {msg && <p className="chip bad" role="status">{msg}</p>}
      <form className="row" onSubmit={(e) => { e.preventDefault(); if (manual.trim()) go(manual.trim()); }}>
        <input className="grow" style={{ flex: 1 }} value={manual} onChange={(e) => setManual(e.target.value)} placeholder="oder Link einfügen" />
        <button className="btn">Öffnen</button>
      </form>
    </>
  );
}
