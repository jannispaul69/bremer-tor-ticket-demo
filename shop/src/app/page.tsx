import Link from "next/link";
import { getAreas, getUpcomingEvents, isConfigured } from "@/lib/data";
import { EventCard } from "@/components/EventCard";
import { HouseCard } from "@/components/HouseCard";
import { SetupNotice } from "@/components/Setup";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams: Promise<{ bereich?: string; kategorie?: string }> }) {
  if (!isConfigured()) return <SetupNotice />;
  const { bereich, kategorie } = await searchParams;
  const [areas, events] = await Promise.all([getAreas(), getUpcomingEvents(bereich)]);
  const cats = [...new Set(events.map((e) => e.category).filter(Boolean))] as string[];
  const shown = kategorie ? events.filter((e) => e.category === kategorie) : events;
  const href = (b?: string, k?: string) => {
    const p = new URLSearchParams(); if (b) p.set("bereich", b); if (k) p.set("kategorie", k);
    const s = p.toString(); return s ? `/?${s}` : "/";
  };
  return (
    <div className="stack lg">
      <section className="hero" style={{ ["--hero-img" as string]: "url('https://images.pexels.com/photos/801863/pexels-photo-801863.jpeg?auto=compress&cs=tinysrgb&w=1800')" }}>
        <div className="label">Bremer Tor Tickets</div>
        <h1 style={{ marginTop: 6, maxWidth: "22ch" }}>Alle Veranstaltungen unserer Häuser an einem Ort</h1>
        <p className="muted" style={{ marginTop: 10 }}>Partys, Brunch, Kohlfahrten, Open Air und Feiern in Bremen und Delmenhorst. Tickets direkt beim Veranstalter, ohne Vorverkaufsgebühr, sofort aufs Handy oder zum Ausdrucken.</p>
        <div className="row" style={{ marginTop: 16 }}><a href="#veranstaltungen" className="btn pri">Veranstaltungen ansehen</a><Link href="/feiern" className="btn">Feier anfragen</Link></div>
      </section>

      {!bereich && !kategorie && (
        <section className="stack">
          <h2>Unsere Häuser</h2>
          <div className="houses">{areas.map((a) => <HouseCard key={a.id} a={a} count={events.filter((e) => e.area_id === a.id).length} />)}</div>
        </section>
      )}

      <section className="stack" id="veranstaltungen" style={{ scrollMarginTop: 80 }}>
        <h2>Alle Veranstaltungen</h2>
        <div className="filters" aria-label="Veranstalter">
          <Link href={href(undefined, kategorie)} className={!bereich ? "on" : ""}>Alle</Link>
          {areas.map((a) => (
            <Link key={a.id} href={href(a.slug, kategorie)} className={bereich === a.slug ? "on" : ""}><i className="dot" style={{ background: a.accent }} />{a.name}</Link>
          ))}
        </div>
        {cats.length > 1 && (
          <div className="filters" aria-label="Kategorie">
            <Link href={href(bereich)} className={!kategorie ? "on" : ""}>Alle Kategorien</Link>
            {cats.map((c) => <Link key={c} href={href(bereich, c)} className={kategorie === c ? "on" : ""}>{c}</Link>)}
          </div>
        )}
      </section>

      {shown.length ? (
        <div className="events">{shown.map((e) => <EventCard key={e.id} e={e} />)}</div>
      ) : (
        <p className="muted">Gerade keine Veranstaltungen im Vorverkauf.</p>
      )}

      <div className="teasers">
        <Link href="/gutscheine" className="teaser" style={{ backgroundImage: "linear-gradient(90deg,rgba(14,15,17,.92) 35%,rgba(14,15,17,.45)),url('https://images.pexels.com/photos/5872351/pexels-photo-5872351.jpeg?auto=compress&cs=tinysrgb&w=900')" }}>
          <div className="label">Gutscheine</div><h3>Abende verschenken</h3><span className="muted">Wertgutscheine ab 10 €, sofort per E-Mail</span>
        </Link>
        <Link href="/feiern" className="teaser" style={{ backgroundImage: "linear-gradient(90deg,rgba(14,15,17,.92) 35%,rgba(14,15,17,.45)),url('https://images.pexels.com/photos/14636315/pexels-photo-14636315.jpeg?auto=compress&cs=tinysrgb&w=900')" }}>
          <div className="label">Feiern & Gruppen</div><h3>Weihnachtsfeier oder Firmenevent?</h3><span className="muted">Unverbindlich anfragen, Angebot in 24 Stunden</span>
        </Link>
      </div>
    </div>
  );
}
