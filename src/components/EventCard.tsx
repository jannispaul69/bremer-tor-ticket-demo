import { eventImage } from "@/lib/ticketDesigns";
import Link from "next/link";
import { dayNum, eur, monShort, time, dateLong } from "@/lib/format";

export function EventCard({ e, more = 0 }: {
  more?: number;
  e: { ticket_design?: string; slug: string; title: string; subtitle: string | null; image_url: string | null; venue: string | null; city: string | null; starts_at: string; category: string | null; from_cents: number; free_entry?: boolean; areas: { name: string; accent: string; hero_image_url?: string | null } };
}) {
  return (
    <Link href={`/veranstaltung/${e.slug}`} className="ev" style={{ ["--accent" as string]: e.areas.accent }}>
      {/* Nichts auf das Plakat legen: Schrift und Motiv bleiben frei, Haus und Termine stehen darunter */}
      <div className="ev-img" style={{ backgroundImage: `url('${eventImage(e)}')` }} />
      <div className="ev-body">
        <div className="datebox"><b>{dayNum(e.starts_at)}</b><span>{monShort(e.starts_at)}</span></div>
        <div className="grow stack" style={{ gap: 2 }}>
          <h3>{e.title}</h3>
          {e.subtitle && <span className="muted ev-sub" style={{ fontSize: ".88rem" }}>{e.subtitle}</span>}
          <span className="dim ev-meta" style={{ fontSize: ".82rem" }}>{dateLong(e.starts_at)}, {time(e.starts_at)} Uhr<span className="ev-venue"> · {[e.venue, e.city].filter(Boolean).join(", ")}</span></span>
          {more > 0 && <span className="ev-more">+ {more} weitere{more === 1 ? "r" : ""} Termin{more === 1 ? "" : "e"}</span>}
        </div>
      </div>
      <div className="ev-foot">
        <span className="ev-tags">
          <span className="ev-area"><i className="dot" style={{ background: e.areas.accent }} />{e.areas.name}</span>
          {e.category && <span className="dim ev-cat">{e.category}</span>}
        </span>
        {e.free_entry ? <b>Eintritt frei</b> : Number.isFinite(e.from_cents) ? <b>ab {eur(e.from_cents)}</b> : <span className="chip warn">ausverkauft</span>}
      </div>
    </Link>
  );
}
