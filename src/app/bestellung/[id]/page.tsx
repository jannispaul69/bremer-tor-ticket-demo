import type { Metadata } from "next";
import Link from "next/link";
import { Fragment } from "react";
import { notFound } from "next/navigation";
import { loadOrderForToken } from "@/lib/orders";
import { adminDb } from "@/lib/supabase/admin";
import { TicketCard } from "@/components/TicketCard";
import { AutoRefresh, PrintButton } from "@/components/PrintButton";
import { Tracking } from "@/components/Tracking";
import { dateLong, eur } from "@/lib/format";
import type { TrackingConfig } from "@/lib/types";
import { WalletButtons } from "@/components/WalletButtons";
import { AddToCalendar } from "@/components/AddToCalendar";
import { icsUrlFor } from "@/lib/calendar-data";
import { siteUrl } from "@/lib/mode";
import "@/app/engage.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Deine Bestellung", robots: { index: false } };

export default async function OrderPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ t?: string; bezahlt?: string }> }) {
  const { id } = await params; const { t, bezahlt } = await searchParams;
  const o = await loadOrderForToken(id, t);
  if (!o) notFound();
  const { data: area } = await adminDb().from("areas").select("tracking").eq("id", o.area_id).single();
  const tickets = [...o.tickets].sort((a, b) => a.ticket_no.localeCompare(b.ticket_no));

  if (o.status === "pending") {
    return (
      <div className="card pad stack" style={{ maxWidth: 560 }}>
        {bezahlt && <AutoRefresh seconds={3} />}
        <h2>{bezahlt ? "Zahlung wird bestätigt …" : "Bestellung noch nicht bezahlt"}</h2>
        <p className="muted">Bestellung {o.order_no}. {bezahlt ? "Das dauert meist nur wenige Sekunden. Die Seite aktualisiert sich von selbst." : "Die Reservierung verfällt nach 20 Minuten."}</p>
      </div>
    );
  }
  if (o.status !== "paid") {
    return <div className="card pad stack" style={{ maxWidth: 560 }}><h2>Bestellung {o.order_no}</h2><p className="muted">Status: {({ cancelled: "abgebrochen", expired: "abgelaufen", refunded: "erstattet" } as Record<string, string>)[o.status] ?? o.status}</p></div>;
  }

  return (
    <div className="stack lg" style={{ ["--accent" as string]: o.areas.accent }}>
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

      {tickets.length > 0 && (
        <div className="row noprint" style={{ gap: 8 }}>
          {[...new Map(tickets.map((tk) => [tk.events.slug, tk.events])).values()].map((ev, _i, arr) => (
            <AddToCalendar key={ev.slug} small label={arr.length > 1 ? `${ev.title} in den Kalender` : "In den Kalender"}
              event={{ uid: `${ev.slug}@bremer-tor-tickets`, title: ev.title, starts_at: ev.starts_at, doors_at: ev.doors_at, venue: ev.venue, city: ev.city, url: `${siteUrl()}/veranstaltung/${ev.slug}` }}
              icsUrl={icsUrlFor(ev.slug)} />
          ))}
        </div>
      )}

      {tickets.length > 0 && <div className="tickets">{await Promise.all(tickets.map(async (tk) => <Fragment key={tk.ticket_no}>{await TicketCard({ t: tk, areaName: o.areas.name, accent: o.areas.accent, actions: tk.status === "valid" ? <WalletButtons ticketNo={tk.ticket_no} orderId={o.id} token={o.access_token} /> : null })}</Fragment>))}</div>}

      {o.vouchers.length > 0 && (
        <div className="stack">
          <h2>Deine Gutscheine</h2>
          <div className="tickets">
            {o.vouchers.map((v) => (
              <div className="vcard" key={v.code}>
                <div className="row between"><b style={{ fontFamily: "var(--f-display)" }}>{o.areas.name}</b><span className="label" style={{ color: "#fff" }}>Gutschein</span></div>
                <div><div className="vval num">{eur(v.initial_cents)}</div>{v.recipient_name && <div style={{ marginTop: 4 }}>für {v.recipient_name}</div>}{v.message && <div className="muted" style={{ fontSize: ".85rem" }}>{v.message}</div>}</div>
                <div className="row between"><span className="mono" style={{ letterSpacing: ".04em" }}>{v.code}</span>{v.expires_at && <small>gültig bis {dateLong(v.expires_at)}</small>}</div>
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
        <p className="dim" style={{ fontSize: ".8rem" }}>Verkäufer: {o.areas.legal_entity ?? o.areas.name}. Eine Rechnung mit ausgewiesener MwSt. folgt (offener Punkt).</p>
      </div>
    </div>
  );
}
