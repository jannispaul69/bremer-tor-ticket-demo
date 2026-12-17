import Link from "next/link";
import { requirePerm, scopeFor } from "@/lib/staff";
import { adminDb } from "@/lib/supabase/admin";
import { AreaFilter } from "@/components/admin/AreaFilter";
import { dateLong, dayNum, eur, eur0, int, monShort, time } from "@/lib/format";
import { eventImage } from "@/lib/ticketDesigns";

const STATUS: Record<string, [string, string]> = { draft: ["Entwurf", ""], published: ["im Verkauf", "ok"], cancelled: ["abgesagt", "bad"] };

export default async function Events({ searchParams }: { searchParams: Promise<{ bereich?: string; vergangen?: string; ansicht?: string }> }) {
  const staff = await requirePerm("events");
  const sp = await searchParams;
  const scope = scopeFor(staff, sp.bereich);
  const { data } = await adminDb().rpc("report_events", { p_area_ids: scope.ids });
  const rows = (data ?? []) as { event_id: string; area_id: string; title: string; starts_at: string; status: string; capacity: number; sold: number; checked_in: number; revenue_cents: number }[];
  const cutoff = Date.now() - 12 * 3600e3;
  const list = sp.vergangen ? rows : rows.filter((e) => new Date(e.starts_at).getTime() >= cutoff).reverse();
  // Plakat, Ort und Preise für die Kachelansicht (wie im Shop)
  const ids = list.map((e) => e.event_id);
  const { data: evData } = ids.length
    ? await adminDb().from("events").select("id, image_url, ticket_design, subtitle, venue, slug, ticket_categories(price_cents, active)").in("id", ids)
    : { data: [] };
  const info = new Map(((evData ?? []) as { id: string; image_url: string | null; ticket_design: string | null; subtitle: string | null; venue: string | null; slug: string; ticket_categories: { price_cents: number; active: boolean }[] }[]).map((x) => [x.id, x]));
  const tiles = sp.ansicht !== "liste";
  const qs = (o: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    Object.entries({ bereich: sp.bereich, vergangen: sp.vergangen, ansicht: sp.ansicht, ...o }).forEach(([k, v]) => v && p.set(k, v));
    const s = p.toString();
    return s ? `/admin/veranstaltungen?${s}` : "/admin/veranstaltungen";
  };
  return (
    <>
      <div className="row between">
        <div><h1>Veranstaltungen</h1><div className="ad-scope">{scope.label}</div></div>
        <div className="row">
          <Link className="btn" href={qs({ vergangen: sp.vergangen ? undefined : "1" })}>{sp.vergangen ? "Nur kommende" : "Vergangene zeigen"}</Link>
          <Link className="btn pri" href={`/admin/veranstaltungen/neu${sp.bereich ? `?bereich=${sp.bereich}` : ""}`}>Neue Veranstaltung</Link>
        </div>
      </div>
      <div className="row between ad-evbar">
        <AreaFilter staff={staff} path="/admin/veranstaltungen" current={sp.bereich} extra={{ vergangen: sp.vergangen, ansicht: sp.ansicht }} />
        <div className="filters ad-viewtoggle" aria-label="Ansicht">
          <Link href={qs({ ansicht: undefined })} className={tiles ? "on" : ""}>Kacheln</Link>
          <Link href={qs({ ansicht: "liste" })} className={tiles ? "" : "on"}>Liste</Link>
        </div>
      </div>
      {tiles ? (
        <div className="ad-evgrid">
          {list.length === 0 && <p className="muted">Keine Veranstaltungen.</p>}
          {list.map((e) => {
            const x = info.get(e.event_id);
            const img = eventImage({ image_url: x?.image_url ?? null, ticket_design: x?.ticket_design });
            const cats = (x?.ticket_categories ?? []).filter((c) => c.active);
            const from = cats.length ? Math.min(...cats.map((c) => c.price_cents)) : null;
            const noTickets = !x?.ticket_categories?.length && !e.capacity;
            const pct = e.capacity ? Math.min(100, (e.sold / e.capacity) * 100) : 0;
            const area = staff.areas.find((a) => a.id === e.area_id);
            return (
              <Link key={e.event_id} href={`/admin/veranstaltungen/${e.event_id}`} className={`ad-tile ${e.status === "cancelled" ? "is-off" : ""}`}>
                <span className="ad-tile-img" style={{ ["--img" as string]: `url('${img}')` }}>
                  <span className="ad-tile-poster" role="img" aria-label={`Plakat: ${e.title}`} />
                  <span className={`chip ${STATUS[e.status]?.[1] ?? ""}`}>{STATUS[e.status]?.[0] ?? e.status}</span>
                </span>
                <span className="ad-tile-body">
                  <span className="ad-tile-date"><b>{dayNum(e.starts_at)}</b><small>{monShort(e.starts_at)}</small></span>
                  <span className="ad-tile-main">
                    <span className="ad-tile-title">{e.title}</span>
                    {x?.subtitle && <span className="ad-tile-sub">{x.subtitle}</span>}
                    <span className="ad-tile-meta">{dateLong(e.starts_at)}, {time(e.starts_at)} Uhr</span>
                    <span className="ad-tile-meta"><i className="dot" style={{ background: area?.accent }} />{area?.name}{x?.venue && x.venue !== area?.name ? ` · ${x.venue}` : ""}</span>
                  </span>
                </span>
                <span className="ad-tile-foot">
                  {noTickets ? (
                    <span className="ad-tile-free"><b>{e.status === "draft" ? "Noch keine Tickets angelegt" : "Eintritt frei"}</b><small>{e.status === "draft" ? "Ticketarten in der Veranstaltung anlegen" : "ohne Ticketverkauf"}</small></span>
                  ) : (
                    <>
                      <span className="ad-tile-nums">
                        <span><b>{int(e.sold)}</b> / {int(e.capacity)} verkauft</span>
                        <span><b>{eur0(e.revenue_cents)}</b> Umsatz</span>
                      </span>
                      <span className="bar"><i style={{ width: `${pct}%` }} /></span>
                      <span className="ad-tile-nums ad-tile-small">
                        <span>{from !== null ? `ab ${eur(from)}` : "keine aktive Ticketart"}</span>
                        <span>{int(e.checked_in)} eingelassen</span>
                      </span>
                    </>
                  )}
                </span>
              </Link>
            );
          })}
        </div>
      ) : (<>
      {/* Handy: kompakte Karten */}
      <div className="ad-evlist">
        {list.length === 0 && <p className="muted">Keine Veranstaltungen.</p>}
        {list.map((e) => {
          const pct = e.capacity ? Math.min(100, (e.sold / e.capacity) * 100) : 0;
          const d = new Date(e.starts_at);
          return (
            <Link key={e.event_id} href={`/admin/veranstaltungen/${e.event_id}`} className="ad-ev">
              <span className="ad-ev-date"><b>{d.toLocaleDateString("de-DE", { day: "2-digit", timeZone: "Europe/Berlin" })}</b><small>{d.toLocaleDateString("de-DE", { month: "short", timeZone: "Europe/Berlin" }).replace(".", "")}</small></span>
              <span className="ad-ev-main">
                <span className="ad-ev-title">{e.title}</span>
                <span className="ad-ev-meta">{time(e.starts_at)} Uhr · {staff.areas.find((a) => a.id === e.area_id)?.name}</span>
                {e.capacity ? <>
                <span className="bar"><i style={{ width: `${pct}%` }} /></span>
                <span className="ad-ev-meta"><b>{int(e.sold)}</b> von {int(e.capacity)} verkauft · {eur0(e.revenue_cents)}</span>
                </> : <span className="ad-ev-meta"><b>{e.status === "draft" ? "Noch keine Tickets angelegt" : "Eintritt frei"}</b></span>}
              </span>
              <span className={`chip ${STATUS[e.status]?.[1] ?? ""}`}>{STATUS[e.status]?.[0] ?? e.status}</span>
            </Link>
          );
        })}
      </div>
      <div className="tbl-wrap ad-evtable"><table>
        <thead><tr><th>Datum</th><th>Veranstaltung</th>{!scope.selected && <th>Bereich</th>}<th>Status</th><th>Auslastung</th><th className="r">Verkauft</th><th className="r">Eingelassen</th><th className="r">Umsatz</th></tr></thead>
        <tbody>
          {list.length === 0 && <tr><td colSpan={8} className="muted">Keine Veranstaltungen.</td></tr>}
          {list.map((e) => (
            <tr key={e.event_id}>
              <td>{dateLong(e.starts_at)}, {time(e.starts_at)}</td>
              <td className="tt"><Link href={`/admin/veranstaltungen/${e.event_id}`}>{e.title}</Link></td>
              {!scope.selected && <td>{staff.areas.find((a) => a.id === e.area_id)?.name}</td>}
              <td><span className={`chip ${STATUS[e.status]?.[1] ?? ""}`}>{STATUS[e.status]?.[0] ?? e.status}</span></td>
              <td><div className="bar"><i style={{ width: `${e.capacity ? Math.min(100, (e.sold / e.capacity) * 100) : 0}%` }} /></div></td>
              <td className="r num">{e.capacity ? `${int(e.sold)} / ${int(e.capacity)}` : e.status === "draft" ? "keine Tickets" : "Eintritt frei"}</td>
              <td className="r num">{int(e.checked_in)}</td>
              <td className="r num">{eur0(e.revenue_cents)}</td>
            </tr>
          ))}
        </tbody>
      </table></div>
      </>)}
    </>
  );
}
