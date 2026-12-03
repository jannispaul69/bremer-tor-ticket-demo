import Link from "next/link";
import { Images } from "lucide-react";
import { dateLong } from "@/lib/format";
import type { GalleryCard as G } from "@/lib/gallery";
import "@/app/gallery.css";

export function GalleryCard({ g }: { g: G }) {
  return (
    <Link href={`/galerie/${g.slug}`} className="gcard" style={{ ["--accent" as string]: g.area.accent }}>
      <div className="gcard-img" style={g.cover ? { backgroundImage: `url('${g.cover}')` } : undefined}>
        <span className="gcard-count"><Images size={14} />{g.count}</span>
      </div>
      <div className="gcard-body">
        <span className="gcard-area"><i className="dot" style={{ background: g.area.accent }} />{g.area.name}</span>
        <h3>{g.title}</h3>
        <span className="dim" style={{ fontSize: ".82rem" }}>{dateLong(g.starts_at)}</span>
      </div>
    </Link>
  );
}

/** Kompakte Reihe "Fotos der letzten Events" (Hausseite, Startseite). */
export function GalleryStrip({ items, title = "Fotos der letzten Events", more = "/galerie" }: { items: G[]; title?: string; more?: string }) {
  if (!items.length) return null;
  return (
    <section className="stack">
      <div className="row between"><h2>{title}</h2><Link href={more} className="sec-link">Alle Galerien →</Link></div>
      <div className="gstrip">{items.map((g) => <GalleryCard key={g.id} g={g} />)}</div>
    </section>
  );
}
