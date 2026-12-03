import type { Metadata } from "next";
import Link from "next/link";
import { getAreas } from "@/lib/data";
import { getPublishedGalleries } from "@/lib/gallery";
import { GalleryCard } from "@/components/GalleryCard";
import "@/app/gallery.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Fotos", description: "Bildergalerien unserer Veranstaltungen: Bremer Tor, Bremer Tor Event, Hudson Eventloft und Waldbühne Bremen." };

export default async function Galleries({ searchParams }: { searchParams: Promise<{ haus?: string }> }) {
  const { haus } = await searchParams;
  const [areas, all] = await Promise.all([getAreas(), getPublishedGalleries()]);
  const list = haus ? all.filter((g) => g.area.slug === haus) : all;
  const withGallery = areas.filter((a) => all.some((g) => g.area.slug === a.slug));
  return (
    <div className="stack lg">
      <div className="stack" style={{ gap: 6 }}>
        <div className="label">Bildergalerien</div>
        <h1>Fotos von unseren Events</h1>
        <p className="muted">Ihr wart dabei? Hier findet ihr die Bilder, sobald unsere Fotografen sie hochgeladen haben.</p>
      </div>
      {withGallery.length > 1 && (
        <div className="filters scroll" aria-label="Haus">
          <Link href="/galerie" className={!haus ? "on" : ""}>Alle</Link>
          {withGallery.map((a) => <Link key={a.id} href={`/galerie?haus=${a.slug}`} className={haus === a.slug ? "on" : ""}><i className="dot" style={{ background: a.accent }} />{a.name}</Link>)}
        </div>
      )}
      {list.length ? <div className="ggrid">{list.map((g) => <GalleryCard key={g.id} g={g} />)}</div>
        : <p className="muted">Noch keine Bildergalerien. Schaut nach der nächsten Veranstaltung wieder vorbei.</p>}
    </div>
  );
}
