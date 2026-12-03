"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Download, Share2, X } from "lucide-react";
import "@/app/gallery.css";

type P = { id: string; width: number | null; height: number | null; photographer: string | null };
const src = (id: string, g: "thumb" | "full") => `/api/galerie/bild/${id}?g=${g}`;

/** Bildraster mit Vollbild-Ansicht: Wischen, Pfeiltasten, Herunterladen, Teilen. Bild-Nr. steht in der Adresse (#7). */
export function GalleryGrid({ photos, title }: { photos: P[]; title: string }) {
  const [idx, setIdx] = useState<number | null>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const n = photos.length;
  const go = useCallback((d: number) => setIdx((i) => (i === null ? i : (i + d + n) % n)), [n]);
  const close = useCallback(() => setIdx(null), []);

  useEffect(() => {
    const m = /^#(\d+)$/.exec(location.hash);
    if (m && Number(m[1]) >= 1 && Number(m[1]) <= n) setIdx(Number(m[1]) - 1);
  }, [n]);
  useEffect(() => {
    if (idx === null) { if (location.hash) history.replaceState(null, "", location.pathname + location.search); return; }
    history.replaceState(null, "", `#${idx + 1}`);
    document.body.style.overflow = "hidden";
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") close(); if (e.key === "ArrowRight") go(1); if (e.key === "ArrowLeft") go(-1); };
    window.addEventListener("keydown", key);
    [1, -1].forEach((d) => { const p = photos[(idx + d + n) % n]; if (p) new Image().src = src(p.id, "full"); });
    return () => { window.removeEventListener("keydown", key); document.body.style.overflow = ""; };
  }, [idx, go, close, photos, n]);

  const cur = idx === null ? null : photos[idx];
  async function share() {
    const url = location.href;
    if (navigator.share) { try { await navigator.share({ title, url }); } catch {} }
    else { await navigator.clipboard?.writeText(url); alertLite("Link kopiert"); }
  }
  const [toast, setToast] = useState<string | null>(null);
  function alertLite(t: string) { setToast(t); setTimeout(() => setToast(null), 1800); }

  return (
    <>
      <div className="g-grid">
        {photos.map((p, i) => (
          <button key={p.id} className="g-cell" onClick={() => setIdx(i)} aria-label={`Bild ${i + 1} von ${n} öffnen`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src(p.id, "thumb")} alt="" loading={i < 12 ? "eager" : "lazy"} decoding="async" />
          </button>
        ))}
      </div>
      {cur && idx !== null && (
        <div className="lb" role="dialog" aria-modal="true" aria-label={`Bild ${idx + 1} von ${n}`}
          onClick={(e) => { if (e.target === e.currentTarget) close(); }}
          onTouchStart={(e) => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }}
          onTouchEnd={(e) => {
            const t = touch.current; touch.current = null; if (!t) return;
            const dx = e.changedTouches[0].clientX - t.x, dy = e.changedTouches[0].clientY - t.y;
            if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) go(dx < 0 ? 1 : -1);
            else if (dy > 90 && Math.abs(dy) > Math.abs(dx)) close();
          }}>
          <div className="lb-top">
            <span className="mono">{idx + 1} / {n}</span>
            <div className="row" style={{ gap: 6 }}>
              <button className="lb-btn" onClick={share} aria-label="Teilen"><Share2 size={20} /></button>
              <a className="lb-btn" href={`/api/galerie/bild/${cur.id}?g=full&dl=1`} aria-label="Herunterladen" download><Download size={20} /></a>
              <button className="lb-btn" onClick={close} aria-label="Schließen"><X size={22} /></button>
            </div>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img key={cur.id} className="lb-img" src={src(cur.id, "full")} alt={`${title}, Bild ${idx + 1}`} style={{ backgroundImage: `url('${src(cur.id, "thumb")}')` }} />
          {n > 1 && <button className="lb-nav prev" onClick={() => go(-1)} aria-label="Vorheriges Bild"><ChevronLeft size={28} /></button>}
          {n > 1 && <button className="lb-nav next" onClick={() => go(1)} aria-label="Nächstes Bild"><ChevronRight size={28} /></button>}
          {cur.photographer && <div className="lb-credit">Foto: {cur.photographer}</div>}
          {toast && <div className="lb-toast">{toast}</div>}
        </div>
      )}
    </>
  );
}
