import type { Metadata } from "next";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { requirePerm, canArea } from "@/lib/staff";
import { adminDb } from "@/lib/supabase/admin";
import { qrPayload } from "@/lib/qr";
import { dateLong, time } from "@/lib/format";
import { PrintButton } from "@/components/PrintButton";
import { PRINT_ASSETS, ticketDesign } from "@/lib/ticketDesigns";
import "./hard.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Hardtickets drucken", robots: { index: false } };

type Row = {
  ticket_no: string; holder_name: string; status: string;
  events: { title: string; starts_at: string; doors_at: string | null; venue: string | null; city: string | null; ticket_design: string | null };
  ticket_categories: { name: string };
};

/**
 * Hardtickets einer Bestellung (Druckerei oder Postversand): je Ticket Vorder- und Rückseite,
 * 156 × 66 mm inkl. 3 mm Beschnitt. Im Druckdialog „Beidseitig, an kurzer Kante“ und „Ränder: keine“ wählen
 * oder als PDF speichern und an die Druckerei geben.
 */
export default async function HardTickets({ params }: { params: Promise<{ id: string }> }) {
  const staff = await requirePerm("orders");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { data } = await adminDb().from("orders")
    .select("id, order_no, area_id, areas(name, legal_entity, address, logo_url), tickets(ticket_no, holder_name, status, events(title, starts_at, doors_at, venue, city, ticket_design), ticket_categories(name))")
    .eq("id", id).maybeSingle();
  if (!data || !canArea(staff, data.area_id)) notFound();
  const o = data as unknown as { order_no: string; areas: { name: string; legal_entity: string | null; address: string | null; logo_url: string | null }; tickets: Row[] };
  const tickets = o.tickets.filter((t) => t.status === "valid").sort((a, b) => a.ticket_no.localeCompare(b.ticket_no));
  const qrs = await Promise.all(tickets.map((t) => QRCode.toString(qrPayload(t.ticket_no), { type: "svg", errorCorrectionLevel: "M", margin: 0 })));

  return (
    <div className="hard-wrap">
      <div className="noprint stack" style={{ gap: 8, marginBottom: 20 }}>
        <h1>Hardtickets {o.order_no}</h1>
        <p className="muted">{tickets.length} Ticket{tickets.length === 1 ? "" : "s"} · je Ticket Vorder- und Rückseite, 156 × 66 mm mit 3 mm Beschnitt. Im Druckdialog „Ränder: keine“ und beidseitigen Druck wählen, oder als PDF für die Druckerei speichern.</p>
        <div className="row"><PrintButton label="Drucken / als PDF speichern" /></div>
      </div>
      {tickets.map((t, i) => {
        const d = ticketDesign(t.events.ticket_design);
        return (
          <div key={t.ticket_no} className="hard-pair">
            <section className="hard front" style={{ backgroundImage: `url('${PRINT_ASSETS.hardFront}')`, ["--accent" as string]: d.accent }}>
              <div className="hard-main">
                {o.areas.logo_url ? <img src={o.areas.logo_url} alt={o.areas.name} className="hard-logo" /> : <div className="hard-house">{o.areas.name}</div>}
                <div className="hard-title">{t.events.title}</div>
                <div className="hard-when">{dateLong(t.events.starts_at)} · Beginn {time(t.events.starts_at)} Uhr{t.events.doors_at ? ` · Einlass ${time(t.events.doors_at)} Uhr` : ""}</div>
                <div className="hard-where">{[t.events.venue, t.events.city].filter(Boolean).join(", ")}</div>
                <div className="hard-meta"><span>{t.ticket_categories.name}</span><span>{t.holder_name}</span></div>
              </div>
              <div className="hard-stub">
                <div className="hard-qr" dangerouslySetInnerHTML={{ __html: qrs[i] }} />
                <div className="hard-no">{t.ticket_no}</div>
              </div>
            </section>
            <section className="hard back" style={{ backgroundImage: `url('${PRINT_ASSETS.hardBack}')` }}>
              <div className="hard-backtext">
                {o.areas.logo_url && <img src={o.areas.logo_url} alt="" className="hard-logo back-logo" />}
                <b>Bremer Tor Tickets</b>
                <p>Bitte den QR-Code am Einlass vorzeigen. Jeder Code gilt einmal. Das Ticket ist auf {t.holder_name} ausgestellt.</p>
                <p>Veranstalter: {o.areas.legal_entity ?? o.areas.name}{o.areas.address ? `, ${o.areas.address}` : ""}</p>
                <p className="hard-no">{t.ticket_no}</p>
              </div>
            </section>
          </div>
        );
      })}
      {tickets.length === 0 && <p className="muted">Diese Bestellung hat keine gültigen Tickets.</p>}
    </div>
  );
}
