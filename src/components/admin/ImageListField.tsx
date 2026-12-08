"use client";
import { useState } from "react";
import { ImagePlus, X } from "lucide-react";

/** Bilder einer Lounge: hochladen oder URL einfügen, Reihenfolge = Liste. Gibt ein Feld `images` (eine URL je Zeile) ab. */
export function ImageListField({ name = "images", initial = [] }: { name?: string; initial?: string[] }) {
  const [list, setList] = useState<string[]>(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [url, setUrl] = useState("");
  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true); setErr(null);
    for (const f of Array.from(files).slice(0, 8)) {
      const fd = new FormData(); fd.append("file", f);
      const r = await fetch("/api/admin/lounge-bild", { method: "POST", body: fd }).catch(() => null);
      const j = r ? await r.json().catch(() => ({})) : {};
      if (r?.ok && j.url) setList((l) => [...l, j.url]); else setErr(j.error || "Upload fehlgeschlagen.");
    }
    setBusy(false);
  }
  return (
    <div className="stack" style={{ gap: 8 }}>
      <input type="hidden" name={name} value={list.join("\n")} />
      {list.length > 0 && (
        <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
          {list.map((u, i) => (
            <span key={u + i} style={{ position: "relative" }}>
              <img src={u} alt="" style={{ width: 120, height: 80, objectFit: "cover", borderRadius: 8, display: "block" }} />
              <button type="button" className="btn sm" aria-label="Bild entfernen" style={{ position: "absolute", top: 4, right: 4, padding: 2 }} onClick={() => setList((l) => l.filter((_, j) => j !== i))}><X size={14} /></button>
            </span>
          ))}
        </div>
      )}
      <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
        <label className="btn sm"><ImagePlus size={14} />{busy ? "Lädt …" : "Bilder hochladen"}<input type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => upload(e.target.files)} /></label>
        <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="oder Bild-URL einfügen" style={{ flex: "1 1 200px" }} />
        <button type="button" className="btn sm" onClick={() => { if (/^https?:\/\/\S+$/.test(url.trim())) { setList((l) => [...l, url.trim()]); setUrl(""); } }}>Hinzufügen</button>
      </div>
      {err && <span className="chip bad">{err}</span>}
    </div>
  );
}
