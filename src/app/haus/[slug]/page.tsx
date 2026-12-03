import type { Metadata } from "next";
import { Logo } from "@/components/Logo";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getAreaBySlug, getUpcomingEvents, isConfigured } from "@/lib/data";
import { EventCard } from "@/components/EventCard";
import { Tracking } from "@/components/Tracking";
import { SetupNotice } from "@/components/Setup";
import { GalleryStrip } from "@/components/GalleryCard";
import { getPublishedGalleries } from "@/lib/gallery";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  if (!isConfigured()) return {};
  const a = await getAreaBySlug((await params).slug);
  return a ? { title: `${a.name}: Tickets & Veranstaltungen`, description: a.about ?? a.tagline ?? undefined } : {};
}

// Seite je Haus. Diese Adresse (z. B. /haus/hudson-eventloft) wird auf den Websites der Häuser als Ticket-Link eingebaut.
export default async function House({ params }: { params: Promise<{ slug: string }> }) {
  if (!isConfigured()) return <SetupNotice />;
  const { slug } = await params;
  const a = await getAreaBySlug(slug);
  if (!a) notFound();
  const [events, galleries] = await Promise.all([getUpcomingEvents(slug), getPublishedGalleries({ areaSlug: slug, limit: 8 })]);
  return (
    <div className="stack lg" style={{ ["--accent" as string]: a.accent }}>
      <Tracking config={a.tracking} events={[{ name: "PageView" }]} />
      <section className="hero" style={{ ["--hero-img" as string]: a.hero_image_url ? `url('${a.hero_image_url}')` : undefined }}>
        {a.logo_url && <Logo src={a.logo_url} name={a.name} className="area-logo" />}
        <h1 style={{ marginTop: 10 }}>{a.name}</h1>
        {a.tagline && <p className="muted" style={{ marginTop: 6, fontSize: "1.05rem" }}>{a.tagline}</p>}
        {a.about && <p style={{ marginTop: 10 }}>{a.about}</p>}
        <div className="row" style={{ marginTop: 16 }}>
          <Link href={`/feiern?haus=${a.slug}`} className="btn pri">Feier anfragen</Link>
          <Link href={`/gutscheine?bereich=${a.slug}`} className="btn">Gutschein verschenken</Link>
          {a.website_url && <a href={a.website_url} className="btn ghost" target="_blank" rel="noopener">Website ↗</a>}
        </div>
        {a.address && <p className="dim" style={{ marginTop: 12, fontSize: ".85rem" }}>{a.address}</p>}
      </section>
      <section className="stack">
        <h2>Veranstaltungen</h2>
        {events.length ? <div className="events">{events.map((e) => <EventCard key={e.id} e={e} />)}</div> : <p className="muted">Gerade keine Veranstaltungen im Vorverkauf. Für private Feiern einfach anfragen.</p>}
      </section>
      <GalleryStrip items={galleries} more={`/galerie?haus=${a.slug}`} />
      <Link href="/" className="btn ghost" style={{ alignSelf: "flex-start" }}>← Alle Häuser und Veranstaltungen</Link>
    </div>
  );
}
