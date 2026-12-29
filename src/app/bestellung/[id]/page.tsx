import type { Metadata } from "next";
import { Fragment } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { loadOrderForToken, syncStripePayment } from "@/lib/orders";
import { adminDb } from "@/lib/supabase/admin";
import { TicketCard } from "@/components/TicketCard";
import { VoucherCard } from "@/components/VoucherCard";
import { ArrowRight, Printer, Truck } from "lucide-react";
import { AutoRefresh, ClearCart, PrintButton } from "@/components/PrintButton";
import { Tracking } from "@/components/Tracking";
import { dateLong, eur } from "@/lib/format";
import type { TrackingConfig } from "@/lib/types";
import { WalletButtons } from "@/components/WalletButtons";
import { AddToCalendar } from "@/components/AddToCalendar";
import { icsUrlFor } from "@/lib/calendar-data";
import { siteUrl } from "@/lib/mode";
import "@/app/engage.css";
import { reservationForOrder } from "@/lib/tables";
import { ensureInvoice, invoicesForOrder } from "@/lib/invoices";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Deine Bestellung", robots: { index: false } };

export default async function OrderPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ t?: string; bezahlt?: string; wallet?: string }> }) {
  const { id } = await params; const { t, bezahlt, wallet } = await searchParams;
  let o = await loadOrderForToken(id, t);
  // Zurück von Stripe, aber der Webhook war noch nicht da: selbst nachsehen
  if (o?.status === "pending" && bezahlt && await syncStripePayment(id).catch((e) => { console.error("[stripe] Abgleich", (e as Error).message); return false; })) {
    o = await loadOrderForToken(id, t);
  }
  if (!o) notFound();
  const { data: area } = await adminDb().from("areas").select("tracking").eq("id", o.area_id).single();
  const tickets = [...o.tickets].sort((a, b) => a.ticket_no.localeCompare(b.ticket_no));
  const res = o.order_items.some((i) => i.kind === "table") ? await reservationForOrder(o.id) : null;
  const { data: sibData } = o.checkout_id
    ? await adminDb().from("orders").select("id, order_no, access_token, status, areas(name)").eq("checkout_id", o.checkout_id).neq("id", o.id)
    : { data: [] };
  const siblings = (sibData ?? []) as unknown as { id: string; order_no: string; access_token: string; status: string; areas: { name: string } }[];

  if (o.status === "paid") await ensureInvoice(o.id); // holt eine fehlende Rechnung nach
  const invoices = await invoicesForOrder(o.id);
  const invoiceLinks = invoices.map((i) => <Link key={i.id} className="btn sm" target="_blank" href={`/rechnung/${i.id}?t=${o.access_token}`}><Printer size={15} />{i.kind === "credit" ? "Stornorechnung" : "Rechnung"} {i.invoice_no}</Link>);

  if (o.status === "pending") {
    return (
      <div className="card pad stack" style={{ maxWidth: 560 }}>
        {bezahlt && <AutoRefresh seconds={3} />}
        <h2>{bezahlt ? "Zahlung wird bestätigt …" : "Bestellung noch nicht bezahlt"}</h2>
        <p className="muted">Bestellung {o.order_no}. {bezahlt ? "Das dauert meist nur wenige Sekunden. Die Seite aktualisiert sich von selbst." : "Ohne Zahlung wird die Reservierung nach kurzer Zeit automatisch aufgehoben."}</p>
      </div>
    );
  }
  if (o.status !== "paid") {
    return <div className="card pad stack" style={{ maxWidth: 560 }}><h2>Bestellung {o.order_no}</h2><p className="muted">Status: {({ cancelled: "abgebrochen", expired: "abgelaufen", refunded: "erstattet" } as Record<string, string>)[o.status] ?? o.status}</p>{invoiceLinks.length > 0 && <div className="row">{invoiceLinks}</div>}</div>;
  }

  return (
    <div className="stack lg" style={{ ["--accent" as string]: o.areas.accent }}>
      {bezahlt && <ClearCart />}
      <Tracking config={area?.tracking as TrackingConfig} events={[{ name: "Purchase", id: o.order_no, value_cents: o.subtotal_cents - o.discount_cents, items: o.tickets.length }]} />
      <div className="row between noprint">
        <div className="stack" style={{ gap: 4 }}>
          <span className="chip ok" style={{ alignSelf: "flex-start" }}>Bezahlt</span>
          <h1>Danke{o.customers.first_name ? `, ${o.customers.first_name}` : ""}!</h1>
          <p className="muted">Bestellung {o.order_no} bei {o.areas.name} · Bestätigung an {o.customers.email}</p>
        </div>
        <div className="row">
          {tickets.length > 0 && <PrintButton />}
          <Link href="/konto" className="btn">Mein Konto</Link>
        </div>
      </div>

      {wallet === "fehler" && <p className="notice noprint">Das Speichern im Wallet klappt gerade nicht. Deine Tickets sind trotzdem gültig: Zeig am Einlass einfach den QR-Code auf dieser Seite.</p>}

      {tickets.length > 0 && (
        <div className="row noprint" style={{ gap: 8 }}>
          {[...new Map(tickets.map((tk) => [tk.events.slug, tk.events])).values()].map((ev, _i, arr) => (
            <AddToCalendar key={ev.slug} small label={arr.length > 1 ? `${ev.title} in den Kalender` : "In den Kalender"}
              event={{ uid: `${ev.slug}@bremer-tor-tickets`, title: ev.title, starts_at: ev.starts_at, doors_at: ev.doors_at, venue: ev.venue, city: ev.city, url: `${siteUrl()}/veranstaltung/${ev.slug}` }}
              icsUrl={icsUrlFor(ev.slug)} />
          ))}
        </div>
      )}

      {siblings.length > 0 && (
        <div className="card pad stack noprint">
          <b>Aus demselben Einkauf</b>
          <p className="dim" style={{ fontSize: ".85rem" }}>Jedes Haus rechnet getrennt ab, deshalb gibt es je Haus eine eigene Bestellung mit eigenen Tickets.</p>
          {siblings.map((x) => (
            <Link key={x.id} href={`/bestellung/${x.id}?t=${x.access_token}`} className="row between sib-link">
              <span>Bestellung {x.order_no} · {x.areas.name}</span><span className="row" style={{ gap: 6 }}>Ansehen <ArrowRight size={16} /></span>
            </Link>
          ))}
        </div>
      )}

      {tickets.length > 0 && <div className="tickets">{(await Promise.all(tickets.map((tk) => TicketCard({ t: tk, areaName: o.areas.name, logo: o.areas.logo_url, accent: o.areas.accent, actions: tk.status === "valid" ? <WalletButtons ticketNo={tk.ticket_no} orderId={o.id} token={o.access_token} /> : null })))).map((el, i) => <Fragment key={tickets[i].id}>{el}</Fragment>)}</div>}

      {res && (
        <div className="card pad stack" style={{ maxWidth: 520 }}>
          <span className={`chip ${res.status === "cancelled" ? "bad" : "ok"}`} style={{ alignSelf: "flex-start" }}>{res.status === "cancelled" ? "Reservierung storniert" : "Tisch reserviert"}</span>
          <h2 style={{ fontSize: "1.3rem" }}>{res.events.title}</h2>
          <p className="muted">{dateLong(res.events.starts_at)}{res.events.venue ? ` · ${res.events.venue}` : ""}</p>
          <div className="sumline"><span>Tisch</span><b>{res.vip_tables.label} · {res.vip_tables.vip_zones.name}</b></div>
          <div className="sumline"><span>Personen</span><span>{res.guests}</span></div>
          <div className="sumline"><span>Mindestverzehr</span><span className="num">{eur(res.min_spend_cents)}</span></div>
          {res.deposit_cents > 0 && <div className="sumline"><span>Anzahlung (wird angerechnet)</span><span className="num">{eur(res.deposit_cents)}</span></div>}
          {res.note && <p className="dim" style={{ fontSize: ".85rem" }}>Eure Wünsche: {res.note}</p>}
          <p className="dim" style={{ fontSize: ".8rem" }}>Nennt am Abend einfach euren Namen beim VIP-Service. Eintrittskarten sind nicht enthalten, sofern nicht anders angegeben.</p>
        </div>
      )}

      {o.vouchers.length > 0 && (
        <div className="stack">
          <h2>Deine Gutscheine</h2>
          <p className="muted">Gilt in allen Häusern von Bremer Tor Tickets. Den Code an der Kasse nennen oder online beim Bestellen eingeben.</p>
          <div className="vlist">
            {o.vouchers.map((v) => (
              <div className="stack" key={v.code} style={{ gap: 10 }}>
                <VoucherCard design={v.design} cents={v.initial_cents} name={v.recipient_name} message={v.message} code={v.code} expires={v.expires_at ? `gültig bis ${dateLong(v.expires_at)}` : undefined} />
                <div className="row noprint" style={{ gap: 8 }}>
                  <Link className="btn sm" href={`/gutschein/${v.code}?o=${o.id}&t=${o.access_token}`} target="_blank"><Printer size={15} />Ansehen und drucken</Link>
                  {v.delivery === "post" && <span className="chip"><Truck size={13} />{v.shipped_at ? `verschickt am ${dateLong(v.shipped_at)}` : `Karte geht per Post an ${v.ship_to?.name ?? ""}`}</span>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="card pad stack noprint" style={{ maxWidth: 520 }}>
        <h3>Beleg</h3>
        {o.order_items.map((i) => <div className="sumline" key={i.id}><span>{i.quantity}× {i.name}</span><span className="num">{eur(i.total_cents)}</span></div>)}
        {o.discount_cents > 0 && <div className="sumline"><span>Rabatt</span><span className="num">−{eur(o.discount_cents)}</span></div>}
        {o.voucher_cents > 0 && <div className="sumline"><span>Gutschein</span><span className="num">−{eur(o.voucher_cents)}</span></div>}
        <div className="sumline total"><span>Bezahlt{o.payment_method ? ` (${o.payment_method})` : ""}</span><span className="num">{eur(o.total_cents)}</span></div>
        <p className="dim" style={{ fontSize: ".8rem" }}>Verkäufer: {o.areas.legal_entity ?? o.areas.name}. Alle Preise inkl. MwSt.{!invoiceLinks.length && o.areas.contact_email ? ` Du brauchst eine Rechnung? Schreib an ${o.areas.contact_email} und nenne deine Bestellnummer.` : ""}</p>
        {invoiceLinks.length > 0 && <div className="row">{invoiceLinks}</div>}
        {o.vouchers.length > 0 && <p className="dim" style={{ fontSize: ".8rem" }}>Beim Gutscheinkauf fällt noch keine MwSt. an, sie entsteht erst beim Einlösen. <Link href={`/widerruf?bestellung=${o.order_no}`}>Vertrag widerrufen</Link> (14 Tage).</p>}
      </div>
    </div>
  );
}
