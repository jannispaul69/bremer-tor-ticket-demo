"use client";
import { useState } from "react";
import { Copy } from "lucide-react";

/** Code/Text zum Kopieren (z. B. Einbau-Code fürs Newsletter-Popup). */
export function CopyField({ value }: { value: string }) {
  const [ok, setOk] = useState(false);
  return (
    <div className="row" style={{ gap: 6, alignItems: "stretch" }}>
      <input readOnly value={value} onFocus={(e) => e.currentTarget.select()} style={{ flex: 1, fontFamily: "ui-monospace, monospace", fontSize: ".8rem" }} />
      <button type="button" className="btn sm" onClick={async () => { await navigator.clipboard?.writeText(value).catch(() => {}); setOk(true); setTimeout(() => setOk(false), 1500); }}>
        <Copy size={14} />{ok ? "Kopiert" : "Kopieren"}
      </button>
    </div>
  );
}
