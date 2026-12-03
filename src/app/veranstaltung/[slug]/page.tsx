import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getEventPage, isConfigured } from "@/lib/data";
import { dateLong, time } from "@/lib/format";
import { BuyBox } from "@/components/BuyBox";
import { Tracking } from "@/components/Tracking";
import { SetupNotice } from "@/components/Setup";
import { galleryTeaser } from "@/lib/gallery";
import "@/app/gallery.css";
import "@/app/engage.css";
import { AddToCalendar } from "@/components/AddToCalendar";
import { icsUrlFor, toCal } from "@/lib/calendar-data";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  if (!isConfigured()) return {};
  const d = await getEventPage((await params).slug);
  if (!d) return {};
  return { title: d.event.title, description: d.event.subtitle ?? d.event.description ?? undefined, openGraph: { images: d.event.image_url ? [d.event.image_url] : [] } };
}

export default async function EventPage({ params }: { params: Promise<{ slug: string }> }) {
  if (!isConfigured()) return <SetupNotice />;
  const d = await getEventPage((await params).slug);
  if (!d) notFound();
  const { event: e, area } = d;
  const gal = e.gallery_published ? await galleryTeaser(e.id) : null;
  const over = new Date(e.ends_at ?? new Date(new Date(e.starts_at).getTime() + 6 * 3600e3)).getTime() < Date.now();
  const galLink = gal && gal.count > 0 && (
    <Link href={`/galerie/${e.slug}`} className="gal-teaser">
      <span className="gal-teaser-imgs">{gal.ids.map((id) => <span key={id} style={{ backgroundImage: `url('/api/galerie/bild/${id}?g=thumb')` }} />)}</span>
      <span className="grow stack" style={{ gap: 0 }}><b>Fotos ansehen</b><span className="muted" style={{ fontSize: ".85rem" }}>{gal.count} Bilder von diesem Abend</span></span>
      <span aria-hidden>→</span>
    </Link>
  );
  return (
    <div className="stack lg" style={{ ["--accent" as string]: area.accent }}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({
        "@context": "https://schema.org", "@type": "Event", name: e.title, startDate: e.starts_at, endDate: e.ends_at ?? undefined,
        eventStatus: e.status === "cancelled" ? "https://schema.org/EventCancelled" : "https://schema.org/EventScheduled",
        location: { "@type": "Place", name: e.venue, address: e.city }, image: e.image_url ? [e.image_url] : undefined, description: e.subtitle ?? e.description ?? undefined,
        organizer: { "@type": "Organization", name: area.legal_entity ?? area.name },
        offers: d.categories.map((c) => ({ "@type": "Offer", name: c.name, price: (c.price_cents / 100).toFixed(2), priceCurrency: "EUR", availability: (d.availability[c.id] ?? 0) > 0 ? "https://schema.org/InStock" : "https://schema.org/SoldOut" })),
      }).replace(/</g, "\\u003c") }} />
      <Tracking config={area.tracking} events={[{ name: "PageView" }, { name: "ViewContent", id: e.id }]} />
      {(e.image_url ?? area.hero_image_url) && <div className="ev-hero" style={{ backgroundImage: `url('${e.image_url ?? area.hero_image_url}')` }} />}
      <div className="detail">
        <div className="stack lg">
          <div className="stack" style={{ gap: 6 }}>
            <div className="row" style={{ gap: 8 }}>
              <Link href={`/haus/${area.slug}`} className="chip"><i className="dot" style={{ background: area.accent }} />{area.name}</Link>
              {e.category && <span className="chip">{e.category}</span>}
              {e.min_age && <span className="chip">ab {e.min_age} Jahren</span>}
              {e.status === "cancelled" && <span className="chip bad">abgesagt</span>}
            </div>
            <h1>{e.title}</h1>
            {e.subtitle && <p className="muted" style={{ fontSize: "1.05rem" }}>{e.subtitle}</p>}
          </div>
          {galLink}
          <div className="grid3 facts">
            <div className="card pad"><div className="label">Datum</div><b>{dateLong(e.starts_at)}</b></div>
            <div className="card pad"><div className="label">Beginn</div><b>{time(e.starts_at)} Uhr</b>{e.doors_at && <div className="muted" style={{ fontSize: ".85rem" }}>Einlass {time(e.doors_at)} Uhr</div>}</div>
            <div className="card pad"><div className="label">Ort</div><b>{e.venue}</b><div className="muted" style={{ fontSize: ".85rem" }}>{e.city}</div></div>
          </div>
          {!over && <div className="row" style={{ gap: 8 }}><AddToCalendar event={toCal({ ...e, areas: { name: area.name, legal_entity: area.legal_entity ?? null, address: (area as { address?: string | null }).address ?? null } } as Parameters<typeof toCal>[0])} icsUrl={icsUrlFor(e.slug)} /></div>}
          {e.description && <div className="stack" style={{ maxWidth: "68ch" }}>{e.description.split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)}</div>}
          <p className="dim" style={{ fontSize: ".82rem" }}>Veranstalter: {area.legal_entity ?? area.name}{area.contact_email ? ` · ${area.contact_email}` : ""}</p>
        </div>
        <div className="sticky">
          {d.salesOpen && e.status === "published" ? (
            <BuyBox eventId={e.id} eventTitle={e.title} area={area} categories={d.categories} addons={d.addons} packages={d.packages} availability={d.availability} maxPerOrder={e.max_per_order} />
          ) : (
            <div className="card pad stack">
              <b>{e.status === "cancelled" ? "Diese Veranstaltung ist abgesagt." : over ? "Diese Veranstaltung ist vorbei. Danke fürs Kommen!" : "Aktuell kein Vorverkauf."}</b>
              {over && e.status !== "cancelled" && (galLink ? <span className="muted" style={{ fontSize: ".88rem" }}>Die Fotos findet ihr in der Galerie.</span> : <span className="muted" style={{ fontSize: ".88rem" }}>Fotos folgen, sobald sie freigegeben sind.</span>)}
              <Link href={`/haus/${area.slug}`} className="btn">Nächste Events im {area.name}</Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
