import type { Metadata } from "next";
import { currentVipEvent, menuFor, tableByToken } from "@/lib/vip";
import { dateLong, time } from "@/lib/format";
import { VipGuest } from "@/components/vip/VipGuest";
import "@/app/vip.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "VIP-Service", robots: { index: false, follow: false } };

// Seite hinter dem QR-Code auf dem VIP-Tisch: bestellen, Betreuer rufen, Rechnung. Kein Konto nötig.
export default async function TablePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const t = await tableByToken(token);
  if (!t || !t.usable) {
    return (
      <div className="vg vg-msg">
        <div className="label">VIP-Service</div>
        <h1>Code nicht aktiv</h1>
        <p className="muted">Dieser Tisch-Code ist nicht (mehr) aktiv. Bitte sprich das Personal direkt an.</p>
      </div>
    );
  }
  const ev = await currentVipEvent(t.area.id);
  const head = (
    <div className="vg-head">
      <div className="label" style={{ color: "var(--accent)" }}>{t.area.name} · VIP-Service</div>
      <h1>{t.zone.name}</h1>
      <div className="vg-table">{t.table.label}</div>
    </div>
  );
  if (!ev) {
    return (
      <div className="vg" style={{ ["--accent" as string]: t.area.accent }}>
        {head}
        <div className="card pad stack">
          <h3>Gerade geschlossen</h3>
          <p className="muted">Der VIP-Service ist im Moment nicht geöffnet. Bei der nächsten Veranstaltung kannst du hier direkt am Tisch bestellen und deinen Betreuer rufen.</p>
        </div>
      </div>
    );
  }
  const menu = await menuFor(ev.id, t.zone.id);
  return (
    <div className="vg" style={{ ["--accent" as string]: t.area.accent }}>
      {head}
      <p className="dim vg-ev">{ev.title} · {dateLong(ev.starts_at)}, {time(ev.starts_at)} Uhr</p>
      <VipGuest token={token} menu={menu.map(({ id, category, name, description, price_cents }) => ({ id, category, name, description, price_cents }))} />
    </div>
  );
}
