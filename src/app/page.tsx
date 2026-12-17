import { eventImage } from "@/lib/ticketDesigns";
import Link from "next/link";
import { getAreas, getUpcomingEvents, isConfigured } from "@/lib/data";
import { EventCard } from "@/components/EventCard";
import { ShowMore } from "@/components/ShowMore";
import { HouseCard } from "@/components/HouseCard";
import { SetupNotice } from "@/components/Setup";
import { HeroStories, type HeroEvent } from "@/components/HeroStories";
import { Reveal } from "@/components/Reveal";
import { GalleryStrip } from "@/components/GalleryCard";
import { getPublishedGalleries } from "@/lib/gallery";
import { NewsletterForm } from "@/components/NewsletterForm";
import "@/app/engage.css";
import { CalendarSubscribe } from "@/components/AddToCalendar";
import { feedUrlFor } from "@/lib/calendar-data";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams: Promise<{ bereich?: string; kategorie?: string }> }) {
  if (!isConfigured()) return <SetupNotice />;
  const { bereich, kategorie } = await searchParams;
  const [areas, events, galleries] = await Promise.all([getAreas(), getUpcomingEvents(bereich), getPublishedGalleries({ limit: 8 }).catch(() => [])]);
  const cats = [...new Set(events.map((e) => e.category).filter(Boolean))] as string[];
  // Reihen (z. B. jeden Sonntag) nur mit dem nächsten Termin zeigen, plus Hinweis auf weitere Termine
  const more = new Map<string, number>();
  const grouped = events.filter((e) => {
    const sid = (e as { series_id?: string | null }).series_id;
    if (!sid) return true;
    more.set(sid, (more.get(sid) ?? -1) + 1);
    return more.get(sid) === 0;
  });
  const shown = kategorie ? grouped.filter((e) => e.category === kategorie) : grouped;
  const hero: HeroEvent[] = grouped.slice(0, 5).map((e) => ({
    slug: e.slug, title: e.title, subtitle: e.subtitle, image: eventImage(e), starts_at: e.starts_at,
    venue: e.venue, city: e.city, from_cents: e.from_cents, free_entry: e.free_entry, area: e.areas.name, accent: e.areas.accent,
  }));
  const href = (b?: string, k?: string) => {
    const p = new URLSearchParams(); if (b) p.set("bereich", b); if (k) p.set("kategorie", k);
    const s = p.toString(); return s ? `/?${s}` : "/";
  };
  return (
    <div className="stack lg">
      {!bereich && !kategorie && hero.length > 0 && (
        <div className="hs-wrap">
          <HeroStories houses={areas.length} events={hero} />
        </div>
      )}

      {!bereich && !kategorie && (
        <Reveal className="stack">
          <div className="sec-head"><h2 className="sec-title">Unsere Häuser</h2></div>
          <div className="houses">{areas.map((a) => <HouseCard key={a.id} a={a} count={events.filter((e) => e.area_id === a.id).length} />)}</div>
        </Reveal>
      )}

      {!bereich && !kategorie && galleries.length > 0 && <Reveal><GalleryStrip items={galleries} /></Reveal>}

      <section className="stack" id="veranstaltungen" style={{ scrollMarginTop: 64 }}>
        <div className="sec-head row between" style={{ gap: 12, flexWrap: "wrap" }}>
          <h2 className="sec-title">Alle Veranstaltungen</h2>
          {(() => { const a = bereich ? areas.find((x) => x.slug === bereich) : null; return <CalendarSubscribe feedUrl={feedUrlFor(a?.slug ?? null)} name={a?.name ?? "Bremer Tor Tickets"} label={a ? `Termine ${a.name} abonnieren` : "Alle Termine abonnieren"} />; })()}
        </div>
        <div className="filterbar">
          <div className="filters scroll" aria-label="Veranstalter">
            <Link href={href(undefined, kategorie)} className={!bereich ? "on" : ""} scroll={false}>Alle</Link>
            {areas.map((a) => (
              <Link key={a.id} href={href(a.slug, kategorie)} className={bereich === a.slug ? "on" : ""} scroll={false}><i className="dot" style={{ background: a.accent }} />{a.name}</Link>
            ))}
          </div>
          {cats.length > 1 && (
            <div className="filters scroll sub" aria-label="Kategorie">
              <Link href={href(bereich)} className={!kategorie ? "on" : ""} scroll={false}>Alle Kategorien</Link>
              {cats.map((c) => <Link key={c} href={href(bereich, c)} className={kategorie === c ? "on" : ""} scroll={false}>{c}</Link>)}
            </div>
          )}
        </div>
        {shown.length ? (
          <ShowMore key={`${bereich ?? ""}|${kategorie ?? ""}`}>{shown.map((e) => <EventCard key={e.id} e={e} more={more.get((e as { series_id?: string | null }).series_id ?? "") ?? 0} />)}</ShowMore>
        ) : (
          <p className="muted">Gerade keine Veranstaltungen im Vorverkauf.</p>
        )}
      </section>

      <Reveal><div className="card pad nl-home"><NewsletterForm areas={areas.map((a) => ({ id: a.id, name: a.name, accent: a.accent }))} source="startseite" back="/" /></div></Reveal>

      <Reveal className="teasers">
        <Link href="/gutscheine" className="teaser" style={{ backgroundImage: "linear-gradient(90deg,rgba(14,15,17,.92) 35%,rgba(14,15,17,.45)),url('https://images.pexels.com/photos/5872351/pexels-photo-5872351.jpeg?auto=compress&cs=tinysrgb&w=900')" }}>
          <div className="label">Gutscheine</div><h3>Abende verschenken</h3><span className="muted">Wertgutscheine ab 10 €, sofort per E-Mail</span>
        </Link>
        <Link href="/feiern" className="teaser" style={{ backgroundImage: "linear-gradient(90deg,rgba(14,15,17,.92) 35%,rgba(14,15,17,.45)),url('https://images.pexels.com/photos/14636315/pexels-photo-14636315.jpeg?auto=compress&cs=tinysrgb&w=900')" }}>
          <div className="label">Feiern & Gruppen</div><h3>Weihnachtsfeier oder Firmenevent?</h3><span className="muted">Unverbindlich anfragen, Angebot in 24 Stunden</span>
        </Link>
      </Reveal>
    </div>
  );
}
