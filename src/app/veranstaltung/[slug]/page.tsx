import { designAsset, eventImage } from "@/lib/ticketDesigns";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getEventPage, isConfigured } from "@/lib/data";
import { dateLong, time } from "@/lib/format";
import { after } from "next/server";
import { BuyBox } from "@/components/BuyBox";
import { visibleCategories } from "@/lib/earlybird";
import { WaitlistForm } from "@/components/WaitlistForm";
import { eventTables } from "@/lib/tables";
import { hasWaiting, processWaitlist } from "@/lib/waitlist";
import { eur } from "@/lib/format";
import "@/app/booking.css";
import { Tracking } from "@/components/Tracking";
import { SetupNotice } from "@/components/Setup";
import { galleryTeaser } from "@/lib/gallery";
import "@/app/gallery.css";
import "@/app/engage.css";
import { AddToCalendar } from "@/components/AddToCalendar";
import { icsUrlFor, toCal } from "@/lib/calendar-data";
import { ArrowRight, CalendarDays, Clock, Crown, Info, MapPin, Navigation, Repeat, Ticket, Users } from "lucide-react";
import { dayNum, monShort } from "@/lib/format";
import { adminDb } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  if (!isConfigured()) return {};
  const d = await getEventPage((await params).slug);
  if (!d) return {};
  return { title: d.event.title, description: d.event.subtitle ?? d.event.description ?? undefined, openGraph: { images: [d.event.image_url ?? designAsset(d.event.ticket_design, "social.jpg")] } };
}

export default async function EventPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ warteliste?: string }> }) {
  if (!isConfigured()) return <SetupNotice />;
  const d = await getEventPage((await params).slug);
  if (!d) notFound();
  const { event: e, area } = d;
  const sp = await searchParams;
  const onSale = d.salesOpen && e.status === "published";
  const shown = visibleCategories(d.categories, d.offers);
  const soldOut = onSale && shown.length > 0 && shown.every((x) => (d.availability[x.cat.id] ?? 0) === 0 && d.offers[x.cat.id]?.state !== "soon");
  const soldOutCats = shown.filter((x) => d.offers[x.cat.id]?.state === "sold_out").map((x) => ({ id: x.regular?.id ?? x.cat.id, name: x.regular?.name ?? x.cat.name }));
  // Freie Plätze (verfallene Reservierungen, Stornos) an die Warteliste geben, ohne den Seitenaufbau aufzuhalten
  if (onSale && !soldOut) after(async () => { if (await hasWaiting(e.id)) await processWaitlist(e.id); });
  const areaAddress = (area as { address?: string | null }).address ?? null;
  const navAddress = e.address || areaAddress || "";
  const navQuery = navAddress && /\d{5}/.test(navAddress) ? navAddress : [e.venue ?? area.name, navAddress || e.city].filter(Boolean).join(", ");
  const routeUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(navQuery)}`;
  const offers = onSale ? await eventTables(e.id) : [];
  const tables = offers.filter((t) => t.kind !== "lounge");
  const lounges = offers.filter((t) => t.kind === "lounge");
  const seriesId = (e as { series_id?: string | null }).series_id;
  const { data: sibs } = seriesId
    ? await adminDb().from("events").select("slug, starts_at").eq("series_id", seriesId).eq("status", "published").neq("id", e.id).gte("starts_at", new Date().toISOString()).order("starts_at").limit(12)
    : { data: [] };
  const siblings = (sibs ?? []) as { slug: string; starts_at: string }[];
  const freeTables = tables.filter((t) => t.available);
  const img = eventImage(e);
  const free = Boolean((e as { free_entry?: boolean }).free_entry) || (onSale && d.categories.length === 0);
  const prices = shown.filter((x) => (d.offers[x.cat.id]?.state ?? "on_sale") === "on_sale").map((x) => x.cat.price_cents);
  const minPrice = prices.length ? Math.min(...prices) : d.categories.length ? Math.min(...d.categories.map((c) => c.price_cents)) : null;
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
        location: { "@type": "Place", name: e.venue ?? area.name, address: navAddress || e.city }, image: e.image_url ? [e.image_url] : undefined, description: e.subtitle ?? e.description ?? undefined,
        organizer: { "@type": "Organization", name: area.legal_entity ?? area.name },
        offers: d.categories.map((c) => ({ "@type": "Offer", name: c.name, price: (c.price_cents / 100).toFixed(2), priceCurrency: "EUR", availability: (d.availability[c.id] ?? 0) > 0 ? "https://schema.org/InStock" : "https://schema.org/SoldOut" })),
      }).replace(/</g, "\\u003c") }} />
      <Tracking config={area.tracking} events={[{ name: "PageView" }, { name: "ViewContent", id: e.id }]} />
      <section className="evp-wrap">
        <div className="evp">
          <div className="evp-bg" aria-hidden style={{ backgroundImage: `url('${img}')` }} />
          <div className="evp-shade" aria-hidden />
          <div className="evp-inner">
            {/* Plakat immer vollständig (16:9), Schrift im Motiv bleibt lesbar */}
            <figure className="evp-poster"><img src={img} alt={`Plakat: ${e.title}`} /></figure>
            <div className="evp-info">
              <div className="row" style={{ gap: 8 }}>
                <Link href={`/haus/${area.slug}`} className="evp-chip"><i className="dot" style={{ background: area.accent }} />{area.name}</Link>
                {e.category && <span className="evp-chip">{e.category}</span>}
                {e.min_age && <span className="evp-chip">ab {e.min_age} Jahren</span>}
                {e.status === "cancelled" && <span className="chip bad">abgesagt</span>}
              </div>
              <h1 className="evp-title">{e.title}</h1>
              {e.subtitle && <p className="evp-sub">{e.subtitle}</p>}
              <ul className="evp-facts">
                <li>
                  <span className="evp-date" aria-hidden><b>{dayNum(e.starts_at)}</b><small>{monShort(e.starts_at)}</small></span>
                  <span><b>{dateLong(e.starts_at)}</b><span className="evp-dim"><Clock size={13} />{e.doors_at && e.doors_at !== e.starts_at ? `Einlass ${time(e.doors_at)} · Beginn ${time(e.starts_at)} Uhr` : `Beginn ${time(e.starts_at)} Uhr`}</span></span>
                </li>
                <li>
                  <span className="evp-ico" aria-hidden><MapPin size={18} /></span>
                  <span><b>{e.venue ?? area.name}</b><span className="evp-dim">{navAddress && navAddress !== e.venue ? navAddress : e.city}</span>
                    <a href={routeUrl} target="_blank" rel="noopener" className="evp-route"><Navigation size={13} />Route starten</a></span>
                </li>
                <li>
                  <span className="evp-ico" aria-hidden><Ticket size={18} /></span>
                  <span><b>{free ? "Eintritt frei" : minPrice !== null ? `Tickets ab ${eur(minPrice)}` : "Tickets"}</b>
                    <span className="evp-dim">{free ? "Kein Ticket nötig, kommt einfach vorbei." : soldOut ? "Aktuell ausverkauft, Warteliste offen" : onSale ? "Digital aufs Handy, sofort per E-Mail" : over ? "Veranstaltung vorbei" : "Aktuell kein Vorverkauf"}</span></span>
                </li>
              </ul>
              <div className="evp-cta">
                {onSale && !free && !soldOut && <a href="#tickets" className="btn evp-btn">Tickets sichern<ArrowRight size={18} /></a>}
                {free && !over && <a href={routeUrl} target="_blank" rel="noopener" className="btn evp-btn"><Navigation size={17} />Route planen</a>}
                {!over && <AddToCalendar event={toCal({ ...e, areas: { name: area.name, legal_entity: area.legal_entity ?? null, address: e.address || areaAddress } } as Parameters<typeof toCal>[0])} icsUrl={icsUrlFor(e.slug)} />}
              </div>
            </div>
          </div>
        </div>
      </section>
      <div className="detail evp-detail">
        <div className="stack lg">
          {galLink}
          {e.description && (
            <section className="stack evp-about">
              <h2 className="evp-h">Über die Veranstaltung</h2>
              <div className="stack evp-text">{e.description.split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)}</div>
            </section>
          )}
          {siblings.length > 0 && (
            <section className="stack" style={{ gap: 10 }}>
              <h2 className="evp-h row" style={{ gap: 8 }}><Repeat size={18} />Weitere Termine</h2>
              <div className="evp-dates">{siblings.map((x) => (
                <Link key={x.slug} href={`/veranstaltung/${x.slug}`} className="evp-dt">
                  <b>{dayNum(x.starts_at)}</b><small>{monShort(x.starts_at)}</small><span>{dateLong(x.starts_at).split(",")[0]} · {time(x.starts_at)}</span>
                </Link>
              ))}</div>
            </section>
          )}
          {e.presale_info && (
            <div className="evp-note">
              <Info size={18} />
              <div className="stack" style={{ gap: 4 }}>
                <b>Vorverkauf & Abendkasse</b>
                {e.presale_info.split(/\n{2,}/).map((p, i) => <p key={i} className="muted" style={{ fontSize: ".9rem", whiteSpace: "pre-line" }}>{p}</p>)}
              </div>
            </div>
          )}
          {lounges.length > 0 && (
            <section className="stack" id="lounges">
              <h2 className="row" style={{ gap: 8, fontSize: "1.3rem" }}><Crown size={20} />VIP-Lounges</h2>
              <div className="lounge-grid">
                {lounges.map((l) => (
                  <Link key={l.table_id} href={`/veranstaltung/${e.slug}/lounge/${l.table_id}`} className="card lounge-card">
                    <div className="lounge-img" style={l.images[0] ? { backgroundImage: `url('${l.images[0]}')` } : undefined}>{!l.available && <span className="chip bad">vergeben</span>}</div>
                    <div className="stack" style={{ gap: 4, padding: 14 }}>
                      <b>{l.label}</b>
                      {l.seats && <span className="muted row" style={{ gap: 4, fontSize: ".85rem" }}><Users size={13} />bis {l.seats} Personen</span>}
                      {l.description && <span className="muted lounge-desc">{l.description}</span>}
                      <span style={{ fontSize: ".9rem" }}>{l.min_spend_cents > 0 && <>Mindestverzehr <b>{eur(l.min_spend_cents)}</b></>}{l.rent_cents > 0 && <> · Miete {eur(l.rent_cents)}</>}</span>
                      <span className="lounge-cta">{l.available ? (l.booking_mode === "request" ? "Anfragen →" : "Ansehen & buchen →") : "Details →"}</span>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}
          <p className="dim" style={{ fontSize: ".82rem" }}>Veranstalter: {area.legal_entity ?? area.name}{area.contact_email ? ` · ${area.contact_email}` : ""}</p>
        </div>
        <div className="sticky stack evp-aside" id="tickets">
          {sp.warteliste && !soldOut && onSale && <div className="notice ok">Für dich sind wieder Tickets frei. Wir halten sie 12 Stunden lang für dich bereit.</div>}
          {soldOut ? (
            <WaitlistForm eventId={e.id} soldOut categories={[]} maxPerOrder={Math.min(e.max_per_order, 10)} />
          ) : onSale && d.categories.length === 0 ? (
            <div className="card pad stack hide-sm">
              <b>Eintritt frei</b>
              <span className="muted" style={{ fontSize: ".88rem" }}>Für diese Veranstaltung braucht ihr kein Ticket. Kommt einfach vorbei!</span>
              <a href={routeUrl} target="_blank" rel="noopener" className="btn">Route planen</a>
            </div>
          ) : onSale ? (
            <>
              <BuyBox eventId={e.id} eventTitle={e.title} area={area} categories={d.categories} addons={d.addons} packages={d.packages} availability={d.availability} offers={d.offers} maxPerOrder={e.max_per_order} />
              {soldOutCats.length > 0 && <WaitlistForm eventId={e.id} soldOut={false} categories={soldOutCats} maxPerOrder={Math.min(e.max_per_order, 10)} />}
            </>
          ) : (
            <div className="card pad stack">
              <b>{e.status === "cancelled" ? "Diese Veranstaltung ist abgesagt." : over ? "Diese Veranstaltung ist vorbei. Danke fürs Kommen!" : "Aktuell kein Vorverkauf."}</b>
              {over && e.status !== "cancelled" && (galLink ? <span className="muted" style={{ fontSize: ".88rem" }}>Die Fotos findet ihr in der Galerie.</span> : <span className="muted" style={{ fontSize: ".88rem" }}>Fotos folgen, sobald sie freigegeben sind.</span>)}
              <Link href={`/haus/${area.slug}`} className="btn">Nächste Events im {area.name}</Link>
            </div>
          )}
          {tables.length > 0 && (
            <Link href={`/veranstaltung/${e.slug}/tisch`} className="card pad table-teaser">
              <span className="grow stack" style={{ gap: 2 }}>
                <b>Tisch reservieren</b>
                <span className="muted" style={{ fontSize: ".86rem" }}>
                  {freeTables.length ? `${freeTables.length} von ${tables.length} Tischen frei · Mindestverzehr ab ${eur(Math.min(...freeTables.map((t) => t.min_spend_cents)))}` : "Alle Tische sind vergeben."}
                </span>
              </span>
              <span aria-hidden>→</span>
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
