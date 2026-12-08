import "server-only";
import QRCode from "qrcode";
import { qrPayload } from "@/lib/qr";
import { dateLong, eur, time } from "@/lib/format";
import type { TicketView } from "@/lib/orders";
import { designAsset, PRINT_ASSETS, ticketDesign } from "@/lib/ticketDesigns";
import { printLogo } from "@/lib/areaLogos";

/**
 * Ticket im gewählten Design des Events. Am Bildschirm: digitales Ticket (Motiv 9:16, Daten und QR-Code darüber).
 * Beim Drucken: Ticketband zum Selbstdrucken (210 × 99 mm, helles Motiv, QR-Code rechts).
 */
export async function TicketCard({ t, areaName, logo, actions }: { t: TicketView; areaName: string; logo?: string | null; accent?: string; actions?: React.ReactNode }) {
  const logoPrint = printLogo(logo);
  const d = ticketDesign(t.events.ticket_design);
  const svg = t.status === "valid" ? await QRCode.toString(qrPayload(t.ticket_no), { type: "svg", errorCorrectionLevel: "M", margin: 1 }) : "";
  const place = [t.events.venue, t.events.city].filter(Boolean).join(", ");
  return (
    <article className={`tk tk-${d.key}`} style={{ ["--accent" as string]: d.accent, ["--tk-bg" as string]: `url('${designAsset(d.key, "digital.webp")}')`, ["--tk-band" as string]: `url('${PRINT_ASSETS.band}')` }}>
      <div className="tk-head">
        {logo && <img src={logo} alt={areaName} className={`tk-logo${logoPrint ? " noprint" : ""}`} />}
        {logoPrint && <img src={logoPrint} alt={areaName} className="tk-logo printonly" />}
        <div className={`tk-brand${logo ? " tk-brand-sm" : ""}`}>{areaName}</div>
        <h3>{t.events.title}</h3>
        <div className="tk-when">{dateLong(t.events.starts_at)} · {time(t.events.starts_at)} Uhr{t.events.doors_at ? ` · Einlass ${time(t.events.doors_at)}` : ""}</div>
      </div>
      <div className="tk-body">
        <div className="full"><div className="label">Name</div><b>{t.holder_name}</b></div>
        <div><div className="label">Kategorie</div>{t.ticket_categories.name}</div>
        <div><div className="label">Preis</div><span className="num">{eur(t.price_cents)}</span></div>
        {place && <div className="full"><div className="label">Ort</div>{place}</div>}
        {t.addon_names.length > 0 && <div className="full"><div className="label">Inklusive</div>{t.addon_names.join(", ")}</div>}
      </div>
      <div className="tk-perf" />
      <div className="tk-qr">
        {t.status === "valid" ? <div className="qrbox" dangerouslySetInnerHTML={{ __html: svg }} /> : <span className="chip bad">storniert</span>}
        <span className="mono tk-no">{t.ticket_no}</span>
        {t.checked_in_at && <span className="chip ok">Eingelassen {time(t.checked_in_at)} Uhr</span>}
        {actions}
      </div>
      <div className="tk-printnote">Bremer Tor Tickets · QR-Code am Einlass vorzeigen · personalisiert, nicht übertragbar ohne Umschreibung</div>
    </article>
  );
}
