import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, Car, Check, Clock, Gift, Globe, Camera, Mail, MapPin, Navigation, PartyPopper, Phone, Users } from "lucide-react";
import { Logo } from "@/components/Logo";
import { getAreaBySlug, getUpcomingEvents, isConfigured } from "@/lib/data";
import { EventCard } from "@/components/EventCard";
import { Tracking } from "@/components/Tracking";
import { SetupNotice } from "@/components/Setup";
import { GalleryStrip } from "@/components/GalleryCard";
import { getPublishedGalleries } from "@/lib/gallery";
import { MapEmbed } from "@/components/MapEmbed";
import { Reveal } from "@/components/Reveal";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  if (!isConfigured()) return {};
  const a = await getAreaBySlug((await params).slug);
  return a ? { title: `${a.name}: Tickets & Veranstaltungen`, description: a.about ?? a.tagline ?? undefined } : {};
}

const lines = (s?: string | null) => (s ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
const pairs = (s?: string | null) => lines(s).map((l) => { const i = l.indexOf(":"); return i > 0 ? [l.slice(0, i).trim(), l.slice(i + 1).trim()] : ["", l]; });

// Seite je Haus. Diese Adresse (z. B. /haus/hudson-eventloft) wird auf den Websites der Häuser als Ticket-Link eingebaut.
export default async function House({ params }: { params: Promise<{ slug: string }> }) {
  if (!isConfigured()) return <SetupNotice />;
  const { slug } = await params;
  const a = await getAreaBySlug(slug);
  if (!a) notFound();
  const [events, galleries] = await Promise.all([getUpcomingEvents(slug), getPublishedGalleries({ areaSlug: slug, limit: 8 }).catch(() => [])]);
  const hours = pairs(a.opening_hours);
  const spaces = pairs(a.spaces);
  const highlights = lines(a.highlights);
  const mapQuery = a.address && /\d{5}/.test(a.address) ? a.address : [a.name, a.address ?? a.city].filter(Boolean).join(", ");
  const tel = a.phone?.replace(/[^\d+]/g, "");
  const nav = [
    ["veranstaltungen", "Veranstaltungen"], ["haus", "Das Haus"], ...(galleries.length ? [["fotos", "Fotos"]] : []), ["anfahrt", "Anfahrt"], ["kontakt", "Kontakt"],
  ];

  return (
    <div className="stack lg house-page" style={{ ["--accent" as string]: a.accent }}>
      <Tracking config={a.tracking} events={[{ name: "PageView" }]} />

      <div className="hh-wrap">
        <section className="hh" style={a.hero_image_url ? { ["--hh-img" as string]: `url('${a.hero_image_url}')` } : undefined}>
          <div className="hh-img" aria-hidden />
          <div className="hh-shade" aria-hidden />
          <div className="hh-body">
            {a.logo_url ? <Logo src={a.logo_url} name={a.name} className="hh-logo" /> : <span className="hs-area"><i className="dot" style={{ background: a.accent }} />{a.city}</span>}
            <h1 className="hh-title">{a.name}</h1>
            {a.tagline && <p className="hh-tag">{a.tagline}</p>}
            <div className="hs-meta">
              {a.address && <span><MapPin size={15} />{a.address}</span>}
              <span><PartyPopper size={15} />{events.length ? `${events.length} Veranstaltung${events.length === 1 ? "" : "en"} im Vorverkauf` : "Feiern auf Anfrage"}</span>
            </div>
            <div className="hs-cta">
              <a href="#veranstaltungen" className="btn hs-btn">Tickets<ArrowRight size={18} /></a>
              <Link href={`/feiern?haus=${a.slug}`} className="btn hs-ghost">Feier anfragen</Link>
            </div>
          </div>
        </section>
        <nav className="hh-nav" aria-label="Abschnitte">
          <div className="filters scroll">{nav.map(([id, label]) => <a key={id} href={`#${id}`}>{label}</a>)}</div>
        </nav>
      </div>

      <section className="stack" id="veranstaltungen">
        <h2 className="sec-title">Veranstaltungen</h2>
        {events.length ? <div className="events">{events.map((e) => <EventCard key={e.id} e={e} />)}</div> : (
          <div className="card pad row between"><span className="muted">Gerade keine Veranstaltungen im Vorverkauf. Für private Feiern und Gruppen einfach anfragen.</span><Link href={`/feiern?haus=${a.slug}`} className="btn sm pri">Anfragen</Link></div>
        )}
      </section>

      <Reveal className="stack" >
        <section id="haus" className="hh-about">
          <div className="stack">
            <h2 className="sec-title">Das Haus</h2>
            {a.about && <p className="hh-lead">{a.about}</p>}
            {highlights.length > 0 && (
              <ul className="hh-high">{highlights.map((h) => <li key={h}><span className="hh-check"><Check size={14} strokeWidth={3} /></span>{h}</li>)}</ul>
            )}
          </div>
          <div className="stack">
            {spaces.length > 0 && (
              <div className="card pad stack">
                <h3 className="row" style={{ gap: 8 }}><Users size={18} />Räume und Platz</h3>
                <dl className="hh-dl">{spaces.map(([k, v], i) => <div key={i}>{k && <dt>{k}</dt>}<dd>{v}</dd></div>)}</dl>
              </div>
            )}
            {hours.length > 0 && (
              <div className="card pad stack">
                <h3 className="row" style={{ gap: 8 }}><Clock size={18} />Öffnungszeiten</h3>
                <dl className="hh-dl">{hours.map(([k, v], i) => <div key={i}>{k && <dt>{k}</dt>}<dd>{v}</dd></div>)}</dl>
              </div>
            )}
          </div>
        </section>
      </Reveal>

      {galleries.length > 0 && <div id="fotos"><GalleryStrip items={galleries} more={`/galerie?haus=${a.slug}`} /></div>}

      <Reveal>
        <section id="anfahrt" className="stack">
          <h2 className="sec-title">Anfahrt</h2>
          <div className="hh-map">
            <MapEmbed query={mapQuery} label={a.name} />
            <div className="card pad stack">
              <div className="row" style={{ gap: 10, alignItems: "flex-start", flexWrap: "nowrap" }}><MapPin size={20} style={{ flex: "none", marginTop: 2 }} /><div><b>{a.name}</b><div className="muted">{a.address ?? a.city}</div></div></div>
              {a.arrival && <div className="row" style={{ gap: 10, alignItems: "flex-start", flexWrap: "nowrap" }}><Car size={20} style={{ flex: "none", marginTop: 2 }} /><p className="muted" style={{ whiteSpace: "pre-line" }}>{a.arrival}</p></div>}
              <div className="hh-route">
                <a className="btn pri" href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(mapQuery)}`} target="_blank" rel="noopener"><Navigation size={16} />Route planen</a>
                <a className="btn" href={`https://maps.apple.com/?daddr=${encodeURIComponent(mapQuery)}`} target="_blank" rel="noopener">Apple Karten</a>
              </div>
            </div>
          </div>
        </section>
      </Reveal>

      <Reveal>
        <section id="kontakt" className="stack">
          <h2 className="sec-title">Kontakt</h2>
          <div className="hh-contact">
            {a.phone && <a className="hh-tile" href={`tel:${tel}`}><Phone size={20} /><span><small>Telefon</small>{a.phone}</span></a>}
            {a.contact_email && <a className="hh-tile" href={`mailto:${a.contact_email}`}><Mail size={20} /><span><small>E-Mail</small>{a.contact_email}</span></a>}
            {a.website_url && <a className="hh-tile" href={a.website_url} target="_blank" rel="noopener"><Globe size={20} /><span><small>Website</small>{a.website_url.replace(/^https?:\/\/(www\.)?/, "")}</span></a>}
            {a.instagram_url && <a className="hh-tile" href={a.instagram_url} target="_blank" rel="noopener"><Camera size={20} /><span><small>Instagram</small>@{a.instagram_url.replace(/\/+$/, "").split("/").pop()}</span></a>}
          </div>
          <div className="hh-teasers">
            <Link href={`/feiern?haus=${a.slug}`} className="hh-cta-card"><PartyPopper size={22} /><span><b>Feier oder Firmenevent planen</b><small>Unverbindlich anfragen, Angebot in 24 Stunden</small></span><ArrowRight size={18} /></Link>
            <Link href={`/gutscheine?bereich=${a.slug}`} className="hh-cta-card"><Gift size={22} /><span><b>Gutschein verschenken</b><small>Wertgutscheine für {a.name}, sofort per E-Mail</small></span><ArrowRight size={18} /></Link>
          </div>
        </section>
      </Reveal>

      <Link href="/" className="btn ghost" style={{ alignSelf: "flex-start" }}>← Alle Häuser und Veranstaltungen</Link>
    </div>
  );
}
