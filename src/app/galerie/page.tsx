import type { Metadata } from "next";
import Link from "next/link";
import { getAreas } from "@/lib/data";
import { getPublishedGalleries } from "@/lib/gallery";
import { GalleryCard } from "@/components/GalleryCard";
import "@/app/gallery.css";
import { PageHero } from "@/components/PageHero";
import { Reveal } from "@/components/Reveal";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Fotos", description: "Bildergalerien unserer Veranstaltungen: Bremer Tor bei Schierenbeck, Bremer Tor Event, Hudson Eventloft und Waldbühne Bremen." };

export default async function Galleries({ searchParams }: { searchParams: Promise<{ haus?: string }> }) {
  const { haus } = await searchParams;
  const [areas, all] = await Promise.all([getAreas(), getPublishedGalleries()]);
  const list = haus ? all.filter((g) => g.area.slug === haus) : all;
  const withGallery = areas.filter((a) => all.some((g) => g.area.slug === a.slug));
  return (
    <div className="stack lg">
      <PageHero kicker="Bildergalerien" title="Fotos von unseren Events"
        text={`Ihr wart dabei? Hier findet ihr die Bilder, sobald unsere Fotografen sie hochgeladen haben. ${all.reduce((n, g) => n + g.count, 0)} Fotos aus ${all.length} Veranstaltung${all.length === 1 ? "" : "en"}.`}
        wall={all.flatMap((g) => g.thumbs).slice(0, 14)} />
      {withGallery.length > 1 && (
        <div className="filters scroll" aria-label="Haus">
          <Link href="/galerie" className={!haus ? "on" : ""}>Alle</Link>
          {withGallery.map((a) => <Link key={a.id} href={`/galerie?haus=${a.slug}`} className={haus === a.slug ? "on" : ""}><i className="dot" style={{ background: a.accent }} />{a.name}</Link>)}
        </div>
      )}
      {list.length ? <Reveal className="ggrid">{list.map((g, i) => <GalleryCard key={g.id} g={g} big={i === 0 && list.length > 2} />)}</Reveal>
        : <p className="muted">Noch keine Bildergalerien. Schaut nach der nächsten Veranstaltung wieder vorbei.</p>}
    </div>
  );
}
