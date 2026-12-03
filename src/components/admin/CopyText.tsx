"use client";
import { useState } from "react";
import { Check, Copy } from "lucide-react";

/** Kopiert einen Pfad der eigenen Seite (z. B. den Ticket-Link für Kund:innen) als vollständige Adresse. */
export function CopyText({ path, label = "Link kopieren" }: { path: string; label?: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button type="button" className="btn sm" onClick={async () => {
      await navigator.clipboard?.writeText(location.origin + path).catch(() => {});
      setOk(true); setTimeout(() => setOk(false), 1500);
    }}>
      {ok ? <Check size={14} /> : <Copy size={14} />}{ok ? "Kopiert" : label}
    </button>
  );
}
