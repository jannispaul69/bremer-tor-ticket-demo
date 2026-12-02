import "server-only";
import QRCode from "qrcode";
import { qrPayload } from "@/lib/qr";
import { dateLong, eur, time } from "@/lib/format";
import type { TicketView } from "@/lib/orders";

export async function TicketCard({ t, areaName, accent, actions }: { t: TicketView; areaName: string; accent: string; actions?: React.ReactNode }) {
  const svg = t.status === "valid" ? await QRCode.toString(qrPayload(t.ticket_no), { type: "svg", errorCorrectionLevel: "M", margin: 1 }) : "";
  return (
    <article className="tk" style={{ ["--accent" as string]: accent }}>
      <div className="tk-head">
        <div className="label">{areaName}</div>
        <h3 style={{ marginTop: 4 }}>{t.events.title}</h3>
        <div className="muted" style={{ fontSize: ".88rem" }}>{dateLong(t.events.starts_at)}, {time(t.events.starts_at)} Uhr{t.events.doors_at ? ` · Einlass ${time(t.events.doors_at)}` : ""}</div>
      </div>
      <div className="tk-body">
        <div className="full"><div className="label">Name</div><b>{t.holder_name}</b></div>
        <div><div className="label">Kategorie</div>{t.ticket_categories.name}</div>
        <div><div className="label">Preis</div><span className="num">{eur(t.price_cents)}</span></div>
        <div className="full"><div className="label">Ort</div>{[t.events.venue, t.events.city].filter(Boolean).join(", ")}</div>
        {t.addon_names.length > 0 && <div className="full"><div className="label">Inklusive</div>{t.addon_names.join(", ")}</div>}
      </div>
      <div className="tk-perf" />
      <div className="tk-qr">
        {t.status === "valid" ? <div className="qrbox" dangerouslySetInnerHTML={{ __html: svg }} /> : <span className="chip bad">storniert</span>}
        <span className="mono" style={{ fontSize: ".95rem", letterSpacing: ".04em" }}>{t.ticket_no}</span>
        {t.checked_in_at && <span className="chip ok">Eingelassen {time(t.checked_in_at)} Uhr</span>}
        {actions}
      </div>
    </article>
  );
}
