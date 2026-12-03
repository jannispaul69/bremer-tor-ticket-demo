"use client";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import type { TrackingConfig } from "@/lib/types";

/**
 * Marketing-Pixel je Bereich (Meta, TikTok, Google Analytics 4, Google Ads).
 * Werden erst nach Einwilligung geladen (Cookie-Hinweis). Ohne Einwilligung passiert nichts.
 * Server-seitige Übermittlung (Meta Conversions API, TikTok Events API) ist vorbereitet, aber noch offen (siehe README).
 */
type Ev = { name: "PageView" | "ViewContent" | "AddToCart" | "InitiateCheckout" | "Purchase"; value_cents?: number; id?: string; items?: number };

declare global {
  interface Window { fbq?: (...a: unknown[]) => void; ttq?: { track: (...a: unknown[]) => void; page: () => void; load: (id: string) => void }; gtag?: (...a: unknown[]) => void; dataLayer?: unknown[]; _btt?: Set<string> }
}

const CONSENT_KEY = "btt_consent";
export function getConsent(): "all" | "necessary" | null {
  try { return (localStorage.getItem(CONSENT_KEY) as "all" | "necessary" | null) ?? null; } catch { return null; }
}

function addScript(src: string) {
  const s = document.createElement("script"); s.async = true; s.src = src; document.head.appendChild(s);
}

function load(cfg: TrackingConfig) {
  window._btt ||= new Set();
  const once = (k: string, f: () => void) => { if (!window._btt!.has(k)) { window._btt!.add(k); f(); } };
  if (cfg.meta_pixel_id) once("meta", () => {
    /* eslint-disable */
    const n: any = (window.fbq = function (...args: unknown[]) { n.callMethod ? n.callMethod(...args) : n.queue.push(args); } as any);
    n.push = n; n.loaded = true; n.version = "2.0"; n.queue = [];
    addScript("https://connect.facebook.net/en_US/fbevents.js");
  });
  if (cfg.meta_pixel_id) once("meta:" + cfg.meta_pixel_id, () => window.fbq!("init", cfg.meta_pixel_id));
  if (cfg.tiktok_pixel_id) once("tt:" + cfg.tiktok_pixel_id, () => {
    const q: unknown[] = [];
    const ttq: any = { _q: q, track: (...a: unknown[]) => q.push(["track", ...a]), page: () => q.push(["page"]), load: () => {} };
    window.ttq = window.ttq || ttq;
    addScript(`https://analytics.tiktok.com/i18n/pixel/events.js?sdkid=${encodeURIComponent(cfg.tiktok_pixel_id!)}&lib=ttq`);
  });
  const gIds = [cfg.ga4_id, cfg.gads_id].filter(Boolean) as string[];
  if (gIds.length) once("gtag", () => {
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer!.push(arguments); } as any;
    window.gtag!("js", new Date());
    addScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gIds[0])}`);
  });
  gIds.forEach((id) => once("g:" + id, () => window.gtag!("config", id)));
}

function fire(cfg: TrackingConfig, ev: Ev) {
  const value = ev.value_cents != null ? ev.value_cents / 100 : undefined;
  const p = { value, currency: "EUR", content_ids: ev.id ? [ev.id] : undefined, num_items: ev.items };
  if (cfg.meta_pixel_id && window.fbq) window.fbq("trackSingle", cfg.meta_pixel_id, ev.name, p, ev.name === "Purchase" && ev.id ? { eventID: ev.id } : undefined);
  if (cfg.tiktok_pixel_id && window.ttq) window.ttq.track(({ Purchase: "CompletePayment" } as Record<string, string>)[ev.name] ?? ev.name, { value, currency: "EUR" });
  if (window.gtag) {
    const gName = ({ PageView: "page_view", ViewContent: "view_item", AddToCart: "add_to_cart", InitiateCheckout: "begin_checkout", Purchase: "purchase" } as const)[ev.name];
    if (cfg.ga4_id) window.gtag("event", gName, { send_to: cfg.ga4_id, value, currency: "EUR", transaction_id: ev.name === "Purchase" ? ev.id : undefined });
    if (cfg.gads_id && cfg.gads_label && ev.name === "Purchase") window.gtag("event", "conversion", { send_to: `${cfg.gads_id}/${cfg.gads_label}`, value, currency: "EUR", transaction_id: ev.id });
  }
}

export function Tracking({ config, events = [] }: { config: TrackingConfig | null | undefined; events?: Ev[] }) {
  const key = JSON.stringify([config, events]);
  useEffect(() => {
    if (!config || getConsent() !== "all") return;
    load(config);
    // Purchase nur einmal je Bestellung (Reload der Bestätigungsseite)
    events.forEach((ev) => {
      if (ev.name === "Purchase" && ev.id) {
        try { if (localStorage.getItem("btt_p_" + ev.id)) return; localStorage.setItem("btt_p_" + ev.id, "1"); } catch {}
      }
      fire(config, ev);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return null;
}

/** Für Klick-Ereignisse (z. B. In den Warenkorb) */
export function trackNow(config: TrackingConfig | null | undefined, ev: Ev) {
  if (!config || getConsent() !== "all") return;
  load(config); fire(config, ev);
}

/** Link im Fußbereich: öffnet die Cookie-Auswahl erneut (Widerruf der Einwilligung). */
export function CookieSettingsLink() {
  return <button type="button" className="linklike" onClick={() => window.dispatchEvent(new Event("btt-consent-open"))}>Cookie-Einstellungen</button>;
}

export function ConsentBanner() {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  useEffect(() => {
    setOpen(getConsent() === null);
    const f = () => setOpen(true);
    window.addEventListener("btt-consent-open", f);
    return () => window.removeEventListener("btt-consent-open", f);
  }, []);
  // Kasse und Scanner sind Arbeitsgeräte des Personals, dort kein Cookie-Hinweis
  if (!open || path.startsWith("/kasse") || path.startsWith("/einlass")) return null;
  const set = (v: "all" | "necessary") => { const prev = getConsent(); try { localStorage.setItem(CONSENT_KEY, v); } catch {} setOpen(false); if (v === "all" || prev === "all") location.reload(); };
  return (
    <div className="consent stack" role="dialog" aria-label="Cookie-Einstellungen">
      <b>Cookies & Messung</b>
      <p className="muted" style={{ fontSize: ".88rem" }}>
        Wir nutzen notwendige Cookies für Warenkorb und Login. Mit deiner Zustimmung messen wir außerdem, über welche Werbung
        Bestellungen zustande kommen (Meta, TikTok, Google). Details in der <a href="/datenschutz">Datenschutzerklärung</a>.
      </p>
      <div className="row">
        <button className="btn pri" onClick={() => set("all")}>Alle akzeptieren</button>
        <button className="btn" onClick={() => set("necessary")}>Nur notwendige</button>
      </div>
    </div>
  );
}
