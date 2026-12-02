import Link from "next/link";
import type { Area } from "@/lib/types";

export function HouseCard({ a, count }: { a: Area; count: number }) {
  return (
    <article className="house" style={{ ["--accent" as string]: a.accent }}>
      <Link href={`/haus/${a.slug}`} className="house-img" style={a.hero_image_url ? { backgroundImage: `linear-gradient(180deg,rgba(14,15,17,.15),rgba(14,15,17,.9)),url('${a.hero_image_url}')` } : undefined}>
        {a.logo_url ? <img src={a.logo_url} alt={a.name} className="house-logo" /> : <span className="house-name">{a.name}</span>}
      </Link>
      <div className="house-body stack" style={{ gap: 6 }}>
        <div className="row between"><h3>{a.name}</h3><i className="dot" style={{ background: a.accent }} /></div>
        <span className="muted" style={{ fontSize: ".9rem" }}>{a.tagline}{a.city ? ` · ${a.city}` : ""}</span>
        <div className="row" style={{ marginTop: "auto", paddingTop: 8 }}>
          <Link href={`/haus/${a.slug}`} className="btn sm pri">{count ? `${count} Veranstaltung${count === 1 ? "" : "en"}` : "Zum Haus"}</Link>
          {a.website_url && <a href={a.website_url} className="btn sm ghost" target="_blank" rel="noopener">Website ↗</a>}
        </div>
      </div>
    </article>
  );
}
