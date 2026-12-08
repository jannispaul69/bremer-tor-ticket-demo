import Link from "next/link";
import { requirePerm, scopeFor } from "@/lib/staff";
import { adminDb } from "@/lib/supabase/admin";
import { AreaFilter } from "@/components/admin/AreaFilter";
import { dateLong } from "@/lib/format";

type Row = { id: string; title: string; starts_at: string; area_id: string; status: string; gallery_published: boolean };
type Stat = { event_id: string; pending: number; approved: number; rejected: number; last_upload: string | null };

export default async function AdminGalleries({ searchParams }: { searchParams: Promise<{ bereich?: string }> }) {
  const staff = await requirePerm("gallery");
  const sp = await searchParams;
  const scope = scopeFor(staff, sp.bereich);
  const db = adminDb();
  const since = new Date(Date.now() - 400 * 86400e3).toISOString();
  const [{ data: evs }, { data: st }, { data: acc }] = await Promise.all([
    db.from("events").select("id, title, starts_at, area_id, status, gallery_published").in("area_id", scope.ids).neq("status", "draft").gte("starts_at", since).order("starts_at", { ascending: false }),
    db.from("gallery_stats").select("*").in("area_id", scope.ids),
    db.from("gallery_access").select("event_id").in("area_id", scope.ids).eq("active", true),
  ]);
  const stats = new Map(((st ?? []) as Stat[]).map((s) => [s.event_id, s]));
  const links = ((acc ?? []) as { event_id: string }[]).reduce<Record<string, number>>((m, a) => ((m[a.event_id] = (m[a.event_id] || 0) + 1), m), {});
  const rows = (evs ?? []) as Row[];
  const now = Date.now();
  const past = rows.filter((e) => new Date(e.starts_at).getTime() < now);
  const coming = rows.filter((e) => new Date(e.starts_at).getTime() >= now).reverse();
  const pendingTotal = rows.reduce((n, e) => n + (stats.get(e.id)?.pending ?? 0), 0);
  const area = (id: string) => staff.areas.find((a) => a.id === id);

  const table = (list: Row[], empty: string) => (
    <div className="tbl-wrap"><table>
      <thead><tr><th>Datum</th><th>Veranstaltung</th>{!scope.selected && <th>Bereich</th>}<th>Galerie</th><th className="r">Offen</th><th className="r">Freigegeben</th><th className="r">Upload-Links</th></tr></thead>
      <tbody>
        {list.length === 0 && <tr><td colSpan={7} className="muted">{empty}</td></tr>}
        {list.map((e) => {
          const s = stats.get(e.id);
          return (
            <tr key={e.id}>
              <td>{dateLong(e.starts_at)}</td>
              <td className="tt"><Link href={`/admin/galerie/${e.id}${sp.bereich ? `?bereich=${sp.bereich}` : ""}`}>{e.title}</Link></td>
              {!scope.selected && <td><i className="dot" style={{ background: area(e.area_id)?.accent, marginRight: 6 }} />{area(e.area_id)?.name}</td>}
              <td>{e.gallery_published ? <span className="chip ok">online</span> : <span className="chip">nicht veröffentlicht</span>}</td>
              <td className="r num">{s?.pending ? <span className="chip warn">{s.pending}</span> : "0"}</td>
              <td className="r num">{s?.approved ?? 0}</td>
              <td className="r num">{links[e.id] ?? 0}</td>
            </tr>
          );
        })}
      </tbody>
    </table></div>
  );

  return (
    <>
      <div className="row between">
        <div><h1>Bildergalerie</h1><div className="ad-scope">{scope.label}</div></div>
        <Link className="btn" href="/galerie" target="_blank">Öffentliche Galerien ansehen</Link>
      </div>
      <AreaFilter staff={staff} path="/admin/galerie" current={sp.bereich} />
      {pendingTotal > 0 && <div className="notice">{pendingTotal} {pendingTotal === 1 ? "Bild wartet" : "Bilder warten"} auf Freigabe.</div>}
      <p className="muted" style={{ fontSize: ".88rem" }}>So geht&apos;s: Veranstaltung öffnen, Upload-Link für den Fotografen anlegen und schicken. Hochgeladene Bilder prüfen und freigeben, dann die Galerie veröffentlichen.</p>
      <h2>Vergangene Veranstaltungen</h2>
      {table(past, "Noch keine vergangenen Veranstaltungen.")}
      <h2>Kommende Veranstaltungen</h2>
      <p className="dim" style={{ fontSize: ".82rem", marginTop: -6 }}>Upload-Links lassen sich schon vorab anlegen, z. B. um sie dem Fotografen mit dem Auftrag zu schicken.</p>
      {table(coming, "Keine kommenden Veranstaltungen.")}
    </>
  );
}
