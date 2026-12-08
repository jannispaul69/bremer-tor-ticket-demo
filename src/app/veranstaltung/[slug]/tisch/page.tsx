import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getEventPage } from "@/lib/data";
import { byZone, eventTables } from "@/lib/tables";
import { dateLong, time } from "@/lib/format";
import { TableBooking } from "@/components/TableBooking";
import "@/app/booking.css";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const d = await getEventPage((await params).slug);
  return d ? { title: `Tisch reservieren · ${d.event.title}` } : {};
}

export default async function TablePage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ lounge?: string }> }) {
  const d = await getEventPage((await params).slug);
  const { lounge } = await searchParams;
  if (!d) notFound();
  const { event: e, area } = d;
  const open = e.status === "published" && new Date(e.starts_at).getTime() > Date.now() - 3600e3;
  // Online buchbar: Tische (wenn am Event eingeschaltet) und Lounges mit Online-Buchung
  const tables = open ? (await eventTables(e.id)).filter((t) => t.booking_mode !== "request") : [];
  const hasLounge = tables.some((t) => t.kind === "lounge");
  return (
    <div className="stack lg" style={{ ["--accent" as string]: area.accent }}>
      <Link href={`/veranstaltung/${e.slug}`} className="dim row" style={{ gap: 6, textDecoration: "none", fontSize: ".9rem" }}><ArrowLeft size={15} />{e.title}</Link>
      <div className="stack" style={{ gap: 4 }}>
        <span className="label">{area.name} · {dateLong(e.starts_at)}, {time(e.starts_at)} Uhr</span>
        <h1>{hasLounge && !tables.some((t) => t.kind === "table") ? "VIP-Lounge buchen" : "Tisch reservieren"}</h1>
        <p className="muted" style={{ maxWidth: "62ch" }}>
          Sichert euch einen festen Tisch mit Service am Platz. Für jeden Tisch gilt ein Mindestverzehr für den ganzen Abend.
          Die Anzahlung bezahlt ihr jetzt online, sie wird vor Ort voll auf euren Verzehr angerechnet.
        </p>
      </div>
      {tables.length === 0 ? (
        <div className="card pad stack" style={{ maxWidth: 560 }}>
          <b>Für diese Veranstaltung können gerade keine Tische online reserviert werden.</b>
          {area.contact_email && <span className="muted">Anfragen gerne an <a href={`mailto:${area.contact_email}`}>{area.contact_email}</a>.</span>}
        </div>
      ) : (
        <TableBooking eventId={e.id} zones={byZone(tables)} initial={lounge && tables.some((t) => t.table_id === lounge && t.available) ? lounge : null} />
      )}
      <p className="dim" style={{ fontSize: ".8rem", maxWidth: "70ch" }}>
        Die Tischreservierung enthält keine Eintrittskarten, sofern bei der Veranstaltung nicht anders angegeben. Wird der Mindestverzehr nicht erreicht,
        wird die Differenz vor Ort berechnet bzw. die Anzahlung nicht erstattet. Veranstalter: {area.legal_entity ?? area.name}.
      </p>
    </div>
  );
}
