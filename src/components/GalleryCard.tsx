import Link from "next/link";
import { ArrowRight, Images } from "lucide-react";
import { dateLong } from "@/lib/format";
import type { GalleryCard as G } from "@/lib/gallery";
import "@/app/gallery.css";

export function GalleryCard({ g, big }: { g: G; big?: boolean }) {
  const extra = g.thumbs.filter((t) => t !== g.cover).slice(0, 3);
  return (
    <Link href={`/galerie/${g.slug}`} className={`gcard spot ${big ? "big" : ""}`} style={{ ["--accent" as string]: g.area.accent }}>
      <div className="gcard-img" style={g.cover ? { backgroundImage: `url('${g.cover}')` } : undefined} />
      <div className="gcard-shade" />
      {extra.length > 0 && (
        <div className="gcard-stack" aria-hidden>{extra.map((t, i) => <span key={i} style={{ backgroundImage: `url('${t}')` }} />)}</div>
      )}
      <span className="gcard-count"><Images size={14} />{g.count} Fotos</span>
      <div className="gcard-body">
        <span className="gcard-area"><i className="dot" style={{ background: g.area.accent }} />{g.area.name} · {dateLong(g.starts_at)}</span>
        <h3>{g.title}</h3>
        <span className="gcard-go">Fotos ansehen <ArrowRight size={15} /></span>
      </div>
    </Link>
  );
}

/** Reihe "Fotos der letzten Events" (Hausseite, Startseite). */
export function GalleryStrip({ items, title = "Fotos der letzten Events", more = "/galerie" }: { items: G[]; title?: string; more?: string }) {
  if (!items.length) return null;
  return (
    <section className="stack">
      <div className="sec-head"><div><div className="label">Bildergalerie</div><h2 className="sec-title">{title}</h2></div><Link href={more} className="sec-link">Alle Galerien →</Link></div>
      <div className="gstrip">{items.map((g) => <GalleryCard key={g.id} g={g} />)}</div>
    </section>
  );
}
