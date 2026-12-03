import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getGallery, photoUrl } from "@/lib/gallery";
import { getUpcomingEvents } from "@/lib/data";
import { dateLong } from "@/lib/format";
import { GalleryGrid } from "@/components/GalleryGrid";
import { EventCard } from "@/components/EventCard";
import { Tracking } from "@/components/Tracking";
import "@/app/gallery.css";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const g = await getGallery((await params).slug);
  if (!g) return {};
  const cover = g.event.gallery_cover_id ?? g.photos[0]?.id;
  return { title: `Fotos: ${g.event.title}`, description: `${g.photos.length} Bilder von ${g.event.title} (${dateLong(g.event.starts_at)}) im ${g.area.name}.`,
    openGraph: { images: cover ? [photoUrl(cover, "full")] : [] } };
}

export default async function Gallery({ params }: { params: Promise<{ slug: string }> }) {
  const g = await getGallery((await params).slug);
  if (!g) notFound();
  const { event: e, area } = g;
  const next = (await getUpcomingEvents(area.slug)).slice(0, 3);
  const credits = [...new Set(g.photos.map((p) => p.photographer).filter(Boolean))];
  return (
    <div className="stack lg" style={{ ["--accent" as string]: area.accent }}>
      <Tracking config={area.tracking} events={[{ name: "PageView" }]} />
      <div className="stack" style={{ gap: 8 }}>
        <div className="row" style={{ gap: 8 }}>
          <Link href={`/haus/${area.slug}`} className="chip"><i className="dot" style={{ background: area.accent }} />{area.name}</Link>
          <span className="chip">{g.photos.length} Fotos</span>
        </div>
        <h1>{e.title}</h1>
        <p className="muted">{dateLong(e.starts_at)}{e.venue ? ` · ${e.venue}` : ""}{credits.length ? ` · Fotos: ${credits.join(", ")}` : ""}</p>
      </div>
      {g.photos.length ? <GalleryGrid photos={g.photos} title={e.title} /> : <p className="muted">Die Bilder kommen in Kürze.</p>}
      <p className="dim" style={{ fontSize: ".8rem" }}>Du bist auf einem Bild und möchtest es entfernen lassen? Schreib uns{area.contact_email ? <> an <a href={`mailto:${area.contact_email}?subject=${encodeURIComponent("Foto entfernen: " + e.title)}`}>{area.contact_email}</a></> : null} und nenne die Bildnummer (steht oben in der Großansicht).</p>
      {next.length > 0 && (
        <section className="stack">
          <h2>Nächstes Mal dabei sein</h2>
          <div className="events">{next.map((n) => <EventCard key={n.id} e={n} />)}</div>
        </section>
      )}
      <Link href="/galerie" className="btn ghost" style={{ alignSelf: "flex-start" }}>← Alle Galerien</Link>
    </div>
  );
}
