import { notFound } from "next/navigation";
import { canArea, requirePerm } from "@/lib/staff";
import { adminDb } from "@/lib/supabase/admin";
import { TicketCard } from "@/components/TicketCard";
import { PrintButton } from "@/components/PrintButton";
import { dateTime, eur } from "@/lib/format";
import type { OrderView } from "@/lib/orders";

export const dynamic = "force-dynamic";

const METHOD: Record<string, string> = { bar: "Bar", karte: "Karte (Terminal)" };

/** Beleg und Tickets eines Kassenverkaufs zum Ausdrucken. */
export default async function Beleg({ params }: { params: Promise<{ id: string }> }) {
  const staff = await requirePerm("pos");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { data } = await adminDb().from("orders")
    .select("*, areas(name, accent, logo_url, contact_email, legal_entity), customers(email, first_name, last_name), order_items(*), tickets(*, events(title, slug, starts_at, doors_at, venue, city, ticket_design), ticket_categories(name)), vouchers!vouchers_order_fk(code, initial_cents, balance_cents, status, recipient_name, message, expires_at)")
    .eq("id", id).maybeSingle();
  const o = data as (OrderView & { shift_id: string | null; cash_given_cents: number | null }) | null;
  if (!o || !o.shift_id || !canArea(staff, o.area_id)) notFound();
  const tickets = [...o.tickets].sort((a, b) => a.ticket_no.localeCompare(b.ticket_no));
  return (
    <div className="stack lg beleg">
      <div className="row between noprint"><a href="/kasse" className="btn sm">Zurück zur Kasse</a><PrintButton label="Drucken" /></div>
      <section className="card pad stack receipt">
        <div><b>{o.areas.legal_entity ?? o.areas.name}</b><div className="muted">{o.areas.name}</div></div>
        <div className="row between"><span>Beleg {o.order_no}</span><span>{dateTime(o.paid_at ?? o.created_at)}</span></div>
        <table><tbody>
          {o.order_items.map((i) => <tr key={i.id}><td>{i.quantity}× {i.name}</td><td className="num" style={{ textAlign: "right" }}>{eur(i.total_cents)}</td></tr>)}
          {o.discount_cents > 0 && <tr><td>Rabatt</td><td className="num" style={{ textAlign: "right" }}>−{eur(o.discount_cents)}</td></tr>}
          <tr><td><b>Summe</b></td><td className="num" style={{ textAlign: "right" }}><b>{eur(o.total_cents)}</b></td></tr>
          <tr><td>Zahlart</td><td style={{ textAlign: "right" }}>{METHOD[o.payment_method ?? ""] ?? "Online"}</td></tr>
          {o.payment_method === "bar" && o.cash_given_cents ? <>
            <tr><td>Gegeben</td><td className="num" style={{ textAlign: "right" }}>{eur(o.cash_given_cents)}</td></tr>
            <tr><td>Rückgeld</td><td className="num" style={{ textAlign: "right" }}>{eur(Math.max(0, o.cash_given_cents - o.total_cents))}</td></tr>
          </> : null}
        </tbody></table>
        {o.status !== "paid" && <div className="chip bad">{o.status === "refunded" ? "storniert" : "nicht bezahlt"}</div>}
        <p className="dim" style={{ fontSize: ".75rem" }}>Enthaltene MwSt. und TSE-Angaben folgen, sobald die Kasse an eine zertifizierte TSE angebunden ist.</p>
      </section>
      {tickets.length > 0 && <div className="tickets">{await Promise.all(tickets.map((tk) => TicketCard({ t: tk, areaName: o.areas.name, logo: o.areas.logo_url, accent: o.areas.accent })))}</div>}
    </div>
  );
}
