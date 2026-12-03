"use client";
import { useState } from "react";
import { Check, Expand } from "lucide-react";
import "@/app/gallery.css";

type P = { id: string; photographer: string | null; status: "pending" | "approved" | "rejected" };
type Op = { op: string; label: string; cls?: string; confirm?: string };

const OPS: Record<P["status"], Op[]> = {
  pending: [{ op: "approve", label: "Freigeben", cls: "pri" }, { op: "reject", label: "Ablehnen" }, { op: "delete", label: "Löschen", cls: "danger", confirm: "Ausgewählte Bilder endgültig löschen?" }],
  approved: [{ op: "cover", label: "Als Titelbild" }, { op: "pending", label: "Zurückziehen" }, { op: "delete", label: "Löschen", cls: "danger", confirm: "Ausgewählte Bilder endgültig löschen?" }],
  rejected: [{ op: "approve", label: "Doch freigeben" }, { op: "delete", label: "Löschen", cls: "danger", confirm: "Ausgewählte Bilder endgültig löschen?" }],
};

/** Bilder einer Veranstaltung prüfen: antippen zum Auswählen, dann Aktion für alle ausgewählten. */
export function PhotoReview({ eventId, photos, status, coverId, action }: {
  eventId: string; photos: P[]; status: P["status"]; coverId: string | null; action: (f: FormData) => Promise<void>;
}) {
  const [sel, setSel] = useState<Set<string>>(new Set());
  const toggle = (id: string) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const all = sel.size === photos.length && photos.length > 0;
  return (
    <form action={async (f) => { await action(f); setSel(new Set()); }} className="stack">
      <input type="hidden" name="event_id" value={eventId} />
      {[...sel].map((id) => <input key={id} type="hidden" name="ids" value={id} />)}
      <div className="review-bar">
        <button type="button" className="btn sm" onClick={() => setSel(all ? new Set() : new Set(photos.map((p) => p.id)))}>{all ? "Auswahl aufheben" : "Alle auswählen"}</button>
        <span className="dim">{sel.size} ausgewählt</span>
        <span className="grow" />
        {OPS[status].map((o) => (
          <button key={o.op} name="op" value={o.op} className={`btn sm ${o.cls ?? ""}`} disabled={!sel.size || (o.op === "cover" && sel.size !== 1)}
            onClick={(e) => { if (o.confirm && !window.confirm(o.confirm)) e.preventDefault(); }}>{o.label}</button>
        ))}
      </div>
      <div className="pick-grid">
        {photos.map((p) => (
          <div key={p.id} className={`pick ${sel.has(p.id) ? "sel" : ""}`}>
            <button type="button" className="pick-hit" onClick={() => toggle(p.id)} aria-pressed={sel.has(p.id)} aria-label="Auswählen">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/galerie/bild/${p.id}?g=thumb`} alt="" loading="lazy" />
            </button>
            <span className="pick-check"><Check size={16} /></span>
            {coverId === p.id && <span className="chip acc pick-st">Titelbild</span>}
            <a className="pick-zoom" href={`/api/galerie/bild/${p.id}?g=full`} target="_blank" rel="noopener" aria-label="Groß ansehen"><Expand size={15} /></a>
            {p.photographer && <span className="pick-by">{p.photographer}</span>}
          </div>
        ))}
      </div>
    </form>
  );
}
