import Link from "next/link";
import type { Area } from "@/lib/types";
import { Logo } from "./Logo";

export function HouseCard({ a, count }: { a: Area; count: number }) {
  return (
    <article className="house" style={{ ["--accent" as string]: a.accent }}>
      <Link href={`/haus/${a.slug}`} className="house-img" style={a.hero_image_url ? { backgroundImage: `linear-gradient(180deg,rgba(14,15,17,.15),rgba(14,15,17,.9)),url('${a.hero_image_url}')` } : undefined}>
        <Logo src={a.logo_url} name={a.name} className="house-logo" />
      </Link>
      <div className="house-body stack" style={{ gap: 6 }}>
        <div className="row between" style={{ flexWrap: "nowrap" }}><h3><Link href={`/haus/${a.slug}`} className="house-link">{a.name}</Link></h3><i className="dot" style={{ background: a.accent }} /></div>
        <span className="dim house-count">{count ? `${count} Veranstaltung${count === 1 ? "" : "en"}` : a.city}</span>
        <span className="muted house-tag" style={{ fontSize: ".9rem" }}>{a.tagline}{a.city ? ` · ${a.city}` : ""}</span>
        <div className="row house-actions" style={{ marginTop: "auto", paddingTop: 8 }}>
          <Link href={`/haus/${a.slug}`} className="btn sm pri">{count ? `${count} Veranstaltung${count === 1 ? "" : "en"}` : "Zum Haus"}</Link>
          {a.website_url && <a href={a.website_url} className="btn sm ghost" target="_blank" rel="noopener">Website ↗</a>}
        </div>
      </div>
    </article>
  );
}
