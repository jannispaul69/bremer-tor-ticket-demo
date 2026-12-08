import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { ArrowLeft } from "lucide-react";
import { qrPayload } from "@/lib/qr";
import { appleReady, googleReady, loadWalletTicket, passDate, passTime, walletHref } from "@/lib/wallet";
import "@/app/engage.css";
import { designAsset, ticketDesign } from "@/lib/ticketDesigns";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Wallet-Ticket", robots: { index: false } };

// Vorschau, wie das Ticket in Apple bzw. Google Wallet aussieht. Wird gezeigt, solange die Wallet-Zugänge fehlen.
export default async function WalletPreview({ params, searchParams }: { params: Promise<{ ticketNo: string }>; searchParams: Promise<{ o?: string; t?: string; typ?: string }> }) {
  const { ticketNo } = await params; const sp = await searchParams;
  const t = await loadWalletTicket(decodeURIComponent(ticketNo), sp.o ?? null, sp.t ?? null);
  if (!t) notFound();
  const kind = sp.typ === "google" ? "google" : "apple";
  const ready = kind === "apple" ? appleReady() : googleReady();
  const svg = await QRCode.toString(qrPayload(t.ticket_no), { type: "svg", errorCorrectionLevel: "M", margin: 1 });
  const back = `/bestellung/${t.order_id}?t=${t.access_token}`;
  return (
    <div className="stack lg wl-page">
      <Link href={back} className="row dim" style={{ gap: 6, textDecoration: "none" }}><ArrowLeft size={16} />Zurück zu den Tickets</Link>
      <div className="wl-grid">
        <div className={`wl-pass ${kind}`} style={{ ["--accent" as string]: ticketDesign(t.event.ticket_design).accent, background: ticketDesign(t.event.ticket_design).background }}>
          <div className="wl-top">
            {t.area.logo_url ? <img className="wl-arealogo" src={t.area.logo_url} alt={t.area.name} /> : <span className="wl-logo">BTT</span>}
            <span className="grow">{kind === "google" ? t.area.name : "Bremer Tor Tickets"}</span>
            <span className="wl-date"><small>Datum</small>{passDate(t.event.starts_at)}</span>
          </div>
          {kind === "apple"
            ? <div className="wl-strip" style={{ backgroundImage: `url('${designAsset(t.event.ticket_design, "wallet/strip@3x.png")}')` }}><div className="wl-primary"><small>{t.area.name}</small><b>{t.event.title}</b></div></div>
            : <div className="wl-primary"><small>{t.area.name}</small><b>{t.event.title}</b></div>}
          <div className="wl-fields">
            <div><small>Beginn</small>{passTime(t.event.starts_at)} Uhr</div>
            {t.event.doors_at && <div><small>Einlass</small>{passTime(t.event.doors_at)} Uhr</div>}
            <div className="r"><small>Kategorie</small>{t.category}</div>
          </div>
          <div className="wl-fields">
            <div><small>Name</small>{t.holder_name}</div>
            <div className="r"><small>Ticket</small><span className="mono">{t.ticket_no}</span></div>
          </div>
          <div className="wl-qr">
            {t.status === "valid" ? <div className="qrbox" dangerouslySetInnerHTML={{ __html: svg }} /> : <span className="chip bad">storniert</span>}
            <span className="mono">{t.ticket_no}</span>
          </div>
          {kind === "google" && <img className="wl-hero" src={designAsset(t.event.ticket_design, "wallet/hero.webp")} alt="" />}
        </div>
        <div className="stack">
          <span className="chip warn" style={{ alignSelf: "flex-start" }}>{ready ? "Wallet bereit" : "Vorschau (Testversion)"}</span>
          <h1>{kind === "apple" ? "Apple Wallet" : "Google Wallet"}</h1>
          {ready ? (
            <p className="muted">Dein Ticket ist bereit. <a href={walletHref(kind, t.ticket_no, t.order_id, t.access_token)}>Jetzt hinzufügen</a>.</p>
          ) : (
            <>
              <p className="muted">So sieht dein Ticket im {kind === "apple" ? "Apple" : "Google"} Wallet aus. In der Testversion fehlen noch die Wallet-Zugänge des Veranstalters, deshalb gibt es hier die Vorschau. Der QR-Code funktioniert trotzdem am Einlass.</p>
              <p className="dim" style={{ fontSize: ".85rem" }}>
                {kind === "apple"
                  ? "Im Live-Betrieb lädt der Button eine .pkpass-Datei, das iPhone fragt dann „Hinzufügen“. Das Ticket erscheint am Veranstaltungstag automatisch auf dem Sperrbildschirm."
                  : "Im Live-Betrieb öffnet der Button Google Wallet mit „Speichern“. Das Ticket liegt dann in der Wallet-App auf dem Android-Handy."}
              </p>
            </>
          )}
          <div className="dim" style={{ fontSize: ".85rem" }}>{t.event.venue}{t.event.city ? `, ${t.event.city}` : ""} · Bestellung {t.order_no}</div>
        </div>
      </div>
    </div>
  );
}
