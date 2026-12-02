import { requireStaff, scopeFor } from "@/lib/staff";
import { adminDb } from "@/lib/supabase/admin";
import { AreaFilter } from "@/components/admin/AreaFilter";
import { dateLong } from "@/lib/format";
import { saveTracking } from "../actions";

const SOURCES = [["instagram", "social", "Instagram"], ["facebook", "social", "Facebook"], ["tiktok", "social", "TikTok"], ["google", "cpc", "Google Ads"], ["newsletter", "email", "Newsletter"], ["plakat", "offline", "Plakat / Flyer (QR)"]];

export default async function TrackingAdmin({ searchParams }: { searchParams: Promise<{ bereich?: string; event?: string; quelle?: string; kampagne?: string }> }) {
  const staff = await requireStaff();
  const sp = await searchParams;
  const scope = scopeFor(staff, sp.bereich);
  const { data: evs } = await adminDb().from("events").select("id, slug, title, starts_at").in("area_id", scope.ids).eq("status", "published").gte("starts_at", new Date().toISOString()).order("starts_at");
  const site = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
  const ev = (evs ?? []).find((e) => e.id === sp.event);
  const src = SOURCES.find((s) => s[0] === sp.quelle);
  const link = ev && src ? `${site}/veranstaltung/${ev.slug}?${new URLSearchParams({ utm_source: src[0], utm_medium: src[1], utm_campaign: sp.kampagne || ev.slug })}` : null;
  return (
    <>
      <div><div className="label">Tracking & Links</div><h1>{scope.label}</h1>
        <p className="muted" style={{ maxWidth: "70ch" }}>Pixel werden nur nach Zustimmung im Cookie-Hinweis geladen. Jeder Bereich hat eigene Konten, damit Werbekosten und Verkäufe sauber getrennt bleiben. Die Herkunft jeder Bestellung (UTM-Link) steht in Übersicht und Bestellungen.</p></div>
      <AreaFilter staff={staff} path="/admin/tracking" current={sp.bereich} />

      <section className="card pad stack">
        <h3>Link-Generator für Werbung</h3>
        <form className="row" action="/admin/tracking" style={{ alignItems: "flex-end" }}>
          {sp.bereich && <input type="hidden" name="bereich" value={sp.bereich} />}
          <label className="field" style={{ minWidth: 260 }}><span>Veranstaltung</span><select name="event" defaultValue={sp.event}>{(evs ?? []).map((e) => <option key={e.id} value={e.id}>{dateLong(e.starts_at)} · {e.title}</option>)}</select></label>
          <label className="field"><span>Kanal</span><select name="quelle" defaultValue={sp.quelle}>{SOURCES.map((s) => <option key={s[0]} value={s[0]}>{s[2]}</option>)}</select></label>
          <label className="field"><span>Kampagne (optional)</span><input name="kampagne" defaultValue={sp.kampagne} /></label>
          <button className="btn pri">Link erzeugen</button>
        </form>
        {link && <div className="card pad mono" style={{ wordBreak: "break-all", fontSize: ".85rem" }}>{link}</div>}
      </section>

      {staff.areas.filter((a) => scope.ids.includes(a.id)).map((a) => (
        <form action={saveTracking} className="card pad stack" key={a.id}>
          <input type="hidden" name="area_id" value={a.id} />
          <h3><i className="dot" style={{ background: a.accent, marginRight: 8 }} />{a.name}</h3>
          <div className="grid3">
            <label className="field"><span>Meta Pixel-ID</span><input name="meta_pixel_id" defaultValue={a.tracking?.meta_pixel_id ?? ""} /></label>
            <label className="field"><span>TikTok Pixel-ID</span><input name="tiktok_pixel_id" defaultValue={a.tracking?.tiktok_pixel_id ?? ""} /></label>
            <label className="field"><span>Google Analytics 4 (G-…)</span><input name="ga4_id" defaultValue={a.tracking?.ga4_id ?? ""} /></label>
            <label className="field"><span>Google Ads (AW-…)</span><input name="gads_id" defaultValue={a.tracking?.gads_id ?? ""} /></label>
            <label className="field"><span>Google Ads Conversion-Label</span><input name="gads_label" defaultValue={a.tracking?.gads_label ?? ""} /></label>
          </div>
          <button className="btn sm pri" style={{ alignSelf: "flex-start" }}>Speichern</button>
        </form>
      ))}
    </>
  );
}
