import Link from "next/link";
import { notFound } from "next/navigation";
import { canArea, requirePerm } from "@/lib/staff";
import { adminDb } from "@/lib/supabase/admin";
import { dateLong, toLocalInput } from "@/lib/format";
import type { EventRow, GalleryAccess, Photo } from "@/lib/types";
import { PhotoUploader } from "@/components/PhotoUploader";
import { PhotoReview } from "@/components/admin/PhotoReview";
import { CopyLink } from "@/components/admin/CopyLink";
import { createAccess, publishGallery, reviewPhotos, setAccessActive } from "../actions";

const TABS: { key: Photo["status"]; label: string }[] = [
  { key: "pending", label: "Offen" }, { key: "approved", label: "Freigegeben" }, { key: "rejected", label: "Abgelehnt" },
];

export default async function AdminGallery({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ status?: string; bereich?: string }> }) {
  const staff = await requirePerm("gallery");
  const { id } = await params; const sp = await searchParams;
  const db = adminDb();
  const { data: ev } = await db.from("events").select("*, areas(name, slug, accent)").eq("id", id).maybeSingle();
  if (!ev || !canArea(staff, ev.area_id)) notFound();
  const e = ev as EventRow & { areas: { name: string; slug: string; accent: string }; gallery_published: boolean; gallery_cover_id: string | null };
  const [{ data: acc }, { data: ph }] = await Promise.all([
    db.from("gallery_access").select("*").eq("event_id", id).order("created_at"),
    db.from("photos").select("id, photographer, status, access_id").eq("event_id", id).order("sort").order("uploaded_at").limit(5000),
  ]);
  const access = (acc ?? []) as GalleryAccess[];
  const photos = (ph ?? []) as Pick<Photo, "id" | "photographer" | "status" | "access_id">[];
  const n = (s: Photo["status"]) => photos.filter((p) => p.status === s).length;
  const status = (TABS.find((t) => t.key === sp.status)?.key ?? (n("pending") ? "pending" : "approved")) as Photo["status"];
  const shown = photos.filter((p) => p.status === status);
  const byAccess = (aid: string) => photos.filter((p) => p.access_id === aid).length;
  const q = (s: string) => `?status=${s}${sp.bereich ? `&bereich=${sp.bereich}` : ""}`;
  const defaultUntil = toLocalInput(new Date(Math.max(Date.now(), new Date(e.starts_at).getTime()) + 21 * 86400e3).toISOString()).slice(0, 10);

  return (
    <>
      <div className="row between">
        <div>
          <div className="label"><Link href={`/admin/galerie${sp.bereich ? `?bereich=${sp.bereich}` : ""}`}>Bildergalerie</Link> · <i className="dot" style={{ background: e.areas.accent }} /> {e.areas.name}</div>
          <h1>{e.title}</h1>
          <p className="muted">{dateLong(e.starts_at)} · {n("approved")} freigegeben · {n("pending")} offen</p>
        </div>
        <div className="row">
          {e.gallery_published && <Link className="btn" href={`/galerie/${e.slug}`} target="_blank">Galerie ansehen</Link>}
          <form action={publishGallery}>
            <input type="hidden" name="event_id" value={e.id} /><input type="hidden" name="publish" value={e.gallery_published ? "0" : "1"} />
            <button className={`btn ${e.gallery_published ? "" : "pri"}`} disabled={!e.gallery_published && n("approved") === 0}>{e.gallery_published ? "Galerie offline nehmen" : "Galerie veröffentlichen"}</button>
          </form>
        </div>
      </div>
      {e.gallery_published
        ? <div className="notice ok">Die Galerie ist online. Neu freigegebene Bilder erscheinen sofort.</div>
        : <div className="notice">Die Galerie ist noch nicht öffentlich. {n("approved") ? "Bilder prüfen und dann veröffentlichen." : "Zuerst Bilder hochladen lassen und freigeben."}</div>}

      <section className="card pad stack">
        <h3>Upload-Links für Fotografen</h3>
        <p className="muted" style={{ fontSize: ".88rem" }}>Jeder Link gilt nur für diese Veranstaltung. Die Person braucht kein Konto: Link am Handy oder Computer öffnen, Bilder auswählen, fertig. Hochgeladene Bilder landen unter „Offen“.</p>
        {access.length > 0 && (
          <div className="tbl-wrap"><table>
            <thead><tr><th>Fotograf/in</th><th>Gültig bis</th><th className="r">Bilder</th><th>Status</th><th></th></tr></thead>
            <tbody>{access.map((a) => {
              const expired = !!a.expires_at && new Date(a.expires_at).getTime() < Date.now();
              return (
                <tr key={a.id}>
                  <td className="tt">{a.name}{a.email && <div className="dim" style={{ fontSize: ".8rem" }}>{a.email}</div>}</td>
                  <td>{a.expires_at ? dateLong(a.expires_at) : "unbegrenzt"}</td>
                  <td className="r num">{byAccess(a.id)}</td>
                  <td>{!a.active ? <span className="chip">deaktiviert</span> : expired ? <span className="chip warn">abgelaufen</span> : <span className="chip ok">aktiv</span>}</td>
                  <td><div className="row" style={{ gap: 6, justifyContent: "flex-end" }}>
                    {a.active && !expired && <CopyLink path={`/fotograf/${a.token}`} title={e.title} />}
                    <form action={setAccessActive}><input type="hidden" name="event_id" value={e.id} /><input type="hidden" name="id" value={a.id} /><input type="hidden" name="active" value={a.active ? "0" : "1"} />
                      <button className="btn sm ghost">{a.active ? "Deaktivieren" : "Aktivieren"}</button></form>
                  </div></td>
                </tr>
              );
            })}</tbody>
          </table></div>
        )}
        <form action={createAccess} className="stack">
          <input type="hidden" name="event_id" value={e.id} />
          <div className="grid3">
            <label className="field"><span>Name (Bildnachweis) *</span><input name="name" required placeholder="z. B. Foto Meyer" /></label>
            <label className="field"><span>E-Mail (optional)</span><input name="email" type="email" /></label>
            <label className="field"><span>Gültig bis</span><input name="expires" type="date" defaultValue={defaultUntil} /></label>
          </div>
          <button className="btn pri" style={{ alignSelf: "flex-start" }}>Upload-Link anlegen</button>
        </form>
      </section>

      <details className="card pad stack">
        <summary><b>Selbst Bilder hochladen</b> <span className="dim">(werden direkt freigegeben)</span></summary>
        <div style={{ marginTop: 12 }}><PhotoUploader eventId={e.id} /></div>
      </details>

      <section className="stack">
        <div className="filters" aria-label="Status">
          {TABS.map((t) => <Link key={t.key} href={q(t.key)} className={status === t.key ? "on" : ""} replace scroll={false}>{t.label} ({n(t.key)})</Link>)}
        </div>
        {status === "pending" && n("pending") > 1 && (
          <form action={reviewPhotos}><input type="hidden" name="event_id" value={e.id} /><button name="op" value="approve_all" className="btn sm">Alle {n("pending")} offenen freigeben</button></form>
        )}
        {shown.length
          ? <PhotoReview key={status} eventId={e.id} photos={shown} status={status} coverId={e.gallery_cover_id} action={reviewPhotos} />
          : <p className="muted">{status === "pending" ? "Keine offenen Bilder." : status === "approved" ? "Noch keine Bilder freigegeben." : "Keine abgelehnten Bilder."}</p>}
      </section>
    </>
  );
}
