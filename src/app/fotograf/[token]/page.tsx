import type { Metadata } from "next";
import { adminDb } from "@/lib/supabase/admin";
import { accessByToken, photoUrl } from "@/lib/gallery";
import { dateLong, time } from "@/lib/format";
import { PhotoUploader } from "@/components/PhotoUploader";
import type { Photo } from "@/lib/types";
import { deleteOwnPhoto } from "./actions";
import "@/app/gallery.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Fotos hochladen", robots: { index: false, follow: false } };

const ST: Record<Photo["status"], [string, string]> = { pending: ["wartet auf Freigabe", "warn"], approved: ["freigegeben", "ok"], rejected: ["nicht verwendet", "bad"] };

// Upload-Seite für Fotografen: geheimer Link je Veranstaltung, kein Login nötig.
export default async function PhotographerUpload({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const a = await accessByToken(token);
  if (!a) return <div className="card pad stack" style={{ maxWidth: 520 }}><h1>Link ungültig</h1><p className="muted">Dieser Upload-Link existiert nicht (mehr). Bitte beim Veranstalter einen neuen Link anfordern.</p></div>;
  const e = a.events;
  const { data } = await adminDb().from("photos").select("id, status, uploaded_at").eq("access_id", a.id).order("uploaded_at", { ascending: false }).limit(300);
  const mine = (data ?? []) as Pick<Photo, "id" | "status" | "uploaded_at">[];
  const count = (s: Photo["status"]) => mine.filter((p) => p.status === s).length;
  return (
    <div className="stack lg up-page" style={{ ["--accent" as string]: e.areas.accent }}>
      <div className="stack" style={{ gap: 6 }}>
        <div className="label">Fotos hochladen · {a.name}</div>
        <h1>{e.title}</h1>
        <p className="muted"><i className="dot" style={{ background: e.areas.accent, marginRight: 6 }} />{e.areas.name} · {dateLong(e.starts_at)}, {time(e.starts_at)} Uhr{e.venue ? ` · ${e.venue}` : ""}</p>
      </div>
      {a.usable ? (
        <section className="card pad stack">
          <PhotoUploader token={token} />
          <p className="dim" style={{ fontSize: ".8rem" }}>Die Bilder werden auf dem Gerät auf max. 2400 Pixel verkleinert und sind erst öffentlich, wenn der Veranstalter sie freigegeben hat.
            {a.expires_at ? ` Dieser Link gilt bis ${dateLong(a.expires_at)}.` : ""}</p>
        </section>
      ) : (
        <div className="notice">{a.expired ? "Dieser Link ist abgelaufen." : "Dieser Link wurde deaktiviert."} Bitte beim Veranstalter melden, falls noch Bilder fehlen.</div>
      )}
      {mine.length > 0 && (
        <section className="stack">
          <div className="row between">
            <h2>Deine Bilder</h2>
            <span className="row" style={{ gap: 6 }}>
              <span className="chip warn">{count("pending")} offen</span><span className="chip ok">{count("approved")} frei</span>
              {count("rejected") > 0 && <span className="chip bad">{count("rejected")} nicht verwendet</span>}
            </span>
          </div>
          <div className="pick-grid">
            {mine.map((p) => (
              <div key={p.id} className={`pick ${p.status}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photoUrl(p.id, "thumb", token)} alt="" loading="lazy" />
                <span className={`chip ${ST[p.status][1]} pick-st`}>{ST[p.status][0]}</span>
                {p.status !== "approved" && a.usable && (
                  <form action={deleteOwnPhoto} className="pick-del"><input type="hidden" name="token" value={token} /><input type="hidden" name="id" value={p.id} /><button className="btn sm" aria-label="Bild löschen">Löschen</button></form>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
