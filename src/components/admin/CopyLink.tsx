"use client";
import { useState } from "react";
import { Copy, Share2 } from "lucide-react";

/** Upload-Link kopieren oder direkt per WhatsApp/Mail teilen (Handy). */
export function CopyLink({ path, title }: { path: string; title: string }) {
  const [ok, setOk] = useState(false);
  const url = () => location.origin + path;
  return (
    <span className="row" style={{ gap: 6 }}>
      <button type="button" className="btn sm" onClick={async () => { await navigator.clipboard?.writeText(url()); setOk(true); setTimeout(() => setOk(false), 1500); }}>
        <Copy size={14} />{ok ? "Kopiert" : "Link kopieren"}
      </button>
      <button type="button" className="btn sm ghost" aria-label="Teilen" onClick={() => {
        if (navigator.share) navigator.share({ title, text: `Upload-Link für die Fotos: ${title}`, url: url() }).catch(() => {});
        else location.href = `mailto:?subject=${encodeURIComponent("Fotos hochladen: " + title)}&body=${encodeURIComponent(url())}`;
      }}><Share2 size={14} /></button>
    </span>
  );
}
