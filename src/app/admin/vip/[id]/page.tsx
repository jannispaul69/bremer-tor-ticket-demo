import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Smartphone } from "lucide-react";
import { adminDb } from "@/lib/supabase/admin";
import { dateLong, time, eur } from "@/lib/format";
import { KIND_LABEL, requireVipManage, staffEvent, vipOpenNow, type VipMenuItem, type VipRequest, type VipTable, type VipZone } from "@/lib/vip";
import { copyMenu, deleteMenuItem, saveMenuItem, setVipMode, starterMenu } from "../actions";

const price = (c: number) => (c / 100).toFixed(2).replace(".", ",");

export default async function VipEvent({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ bereich?: string }> }) {
  const staff = await requireVipManage();
  const { id } = await params;
  const sp = await searchParams;
  const ev = await staffEvent(staff, id);
  if (!ev) notFound();
  const db = adminDb();
  const [{ data: m }, { data: z }, { data: t }, { data: r }, { data: others }] = await Promise.all([
    db.from("vip_menu_items").select("*").eq("event_id", ev.id).order("sort").order("name"),
    db.from("vip_zones").select("*").eq("area_id", ev.area_id).order("sort"),
    db.from("vip_tables").select("id, label, zone_id").eq("area_id", ev.area_id),
    db.from("vip_requests").select("*").eq("event_id", ev.id).order("created_at", { ascending: false }).limit(500),
    db.from("events").select("id, title, starts_at").in("area_id", staff.areas.map((a) => a.id)).neq("id", ev.id).neq("vip_mode", "off").order("starts_at", { ascending: false }).limit(40),
  ]);
  const menu = (m ?? []) as VipMenuItem[];
  const zones = (z ?? []) as VipZone[];
  const tables = new Map(((t ?? []) as Pick<VipTable, "id" | "label" | "zone_id">[]).map((x) => [x.id, x]));
  const reqs = (r ?? []) as VipRequest[];
  const area = staff.areas.find((a) => a.id === ev.area_id);
  const zoneName = (id: string) => zones.find((x) => x.id === id)?.name ?? "?";
  const back = `/admin/vip${sp.bereich ? `?bereich=${sp.bereich}` : ""}`;

  const orders = reqs.filter((x) => x.kind === "order" && x.status !== "cancelled");
  const revenue = orders.reduce((s, x) => s + x.total_cents, 0);
  const reacted = reqs.filter((x) => x.accepted_at);
  const avgMin = reacted.length ? reacted.reduce((s, x) => s + (new Date(x.accepted_at!).getTime() - new Date(x.created_at).getTime()), 0) / reacted.length / 60000 : null;
  const top = new Map<string, number>();
  for (const o of orders) for (const i of o.items) top.set(i.name, (top.get(i.name) ?? 0) + i.qty);
  const topList = [...top.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);

  const itemForm = (it?: VipMenuItem) => (
    <form action={saveMenuItem} className="stack" style={{ gap: 8 }}>
      <input type="hidden" name="event_id" value={ev.id} />
      {it && <input type="hidden" name="id" value={it.id} />}
      <div className="grid3">
        <label className="field"><span>Name *</span><input name="name" defaultValue={it?.name} required placeholder="z. B. Moët & Chandon" /></label>
        <label className="field"><span>Kategorie</span><input name="category" defaultValue={it?.category ?? ""} placeholder="z. B. Champagner" list="vip-cats" /></label>
        <label className="field"><span>Preis in € *</span><input name="price" inputMode="decimal" defaultValue={it ? price(it.price_cents) : ""} required placeholder="119,00" /></label>
      </div>
      <div className="row" style={{ alignItems: "flex-end" }}>
        <label className="field grow"><span>Beschreibung</span><input name="description" defaultValue={it?.description ?? ""} placeholder="z. B. 0,75 l im Kühler mit Gläsern" /></label>
        <label className="field" style={{ width: 80 }}><span>Reihenf.</span><input name="sort" type="number" defaultValue={it?.sort ?? (menu.length + 1) * 10} /></label>
      </div>
      {zones.length > 1 && (
        <div className="row" style={{ gap: 12 }}>
          <span className="label">Nur in</span>
          {zones.map((zz) => <label key={zz.id} className="check"><input type="checkbox" name="zone_ids" value={zz.id} defaultChecked={it?.zone_ids?.includes(zz.id)} /> {zz.name}</label>)}
          <span className="dim" style={{ fontSize: ".78rem" }}>(nichts gewählt = alle Ecken)</span>
        </div>
      )}
      <div className="row">
        {it && <label className="check"><input type="checkbox" name="active" defaultChecked={it.active} /> bestellbar</label>}
        <button className={`btn sm ${it ? "" : "pri"}`}>{it ? "Speichern" : "Hinzufügen"}</button>
      </div>
    </form>
  );

  return (
    <>
      <Link href={back} className="dim row" style={{ gap: 6, textDecoration: "none", fontSize: ".88rem" }}><ArrowLeft size={15} />VIP-Service</Link>
      <div className="row between">
        <div>
          <div className="label"><i className="dot" style={{ background: area?.accent, marginRight: 6 }} />{area?.name} · VIP-Service</div>
          <h1>{ev.title}</h1>
          <p className="muted">{dateLong(ev.starts_at)}, {time(ev.starts_at)} Uhr</p>
        </div>
        <Link className="btn" href={`/vip?event=${ev.id}`}><Smartphone size={16} />VIP-App für diese Veranstaltung</Link>
      </div>

      <section className="card pad stack">
        <div className="row between"><h3>VIP-Service</h3>{vipOpenNow(ev) ? <span className="chip ok">läuft gerade</span> : <span className="chip">gerade nicht offen</span>}</div>
        <form action={setVipMode} className="row">
          <input type="hidden" name="event_id" value={ev.id} />
          {([["off", "Aus"], ["auto", "Automatisch (2 Std. vor Einlass bis 3 Std. nach Ende)"], ["open", "Jetzt offen"]] as const).map(([k, l]) => (
            <label key={k} className="check"><input type="radio" name="mode" value={k} defaultChecked={ev.vip_mode === k} /> {l}</label>
          ))}
          <button className="btn sm pri">Speichern</button>
        </form>
        {zones.length === 0 && <div className="notice">Für {area?.name} sind noch keine VIP-Ecken angelegt. <Link href={`/admin/vip?ansicht=tische${area ? `&bereich=${area.slug}` : ""}`}>Ecken und Tische anlegen</Link></div>}
        {ev.status !== "published" && <div className="notice">Die Veranstaltung ist nicht veröffentlicht. Der VIP-Service öffnet erst, wenn sie online ist.</div>}
      </section>

      <section className="stack">
        <div className="row between"><h2>Karte ({menu.length})</h2></div>
        <datalist id="vip-cats">{[...new Set(menu.map((x) => x.category).filter(Boolean))].map((c) => <option key={c} value={c!} />)}<option value="Champagner" /><option value="Flaschen" /><option value="Longdrinks" /><option value="Alkoholfrei" /><option value="Extras" /></datalist>
        {menu.length === 0 && (
          <div className="card pad stack">
            <p className="muted">Noch keine Karte. Schnell starten:</p>
            <div className="row">
              <form action={starterMenu}><input type="hidden" name="event_id" value={ev.id} /><button className="btn sm">Beispielkarte einfügen (Champagner, Flaschen, Longdrinks …)</button></form>
              {(others ?? []).length > 0 && (
                <form action={copyMenu} className="row" style={{ gap: 6 }}>
                  <input type="hidden" name="event_id" value={ev.id} />
                  <select name="from_event_id" aria-label="Karte übernehmen von">{(others ?? []).map((o) => <option key={o.id} value={o.id}>{o.title} ({dateLong(o.starts_at)})</option>)}</select>
                  <button className="btn sm">Karte übernehmen</button>
                </form>
              )}
            </div>
          </div>
        )}
        {menu.map((it) => (
          <details key={it.id} className="card pad">
            <summary className="row between" style={{ cursor: "pointer", listStyle: "none" }}>
              <span className="grow"><b>{it.name}</b> {it.category && <span className="dim">· {it.category}</span>}
                {it.zone_ids?.length ? <span className="chip" style={{ marginLeft: 6 }}>nur {it.zone_ids.map(zoneName).join(", ")}</span> : null}
                {!it.active && <span className="chip warn" style={{ marginLeft: 6 }}>pausiert</span>}</span>
              <span className="num">{it.price_cents ? eur(it.price_cents) : "ohne Aufpreis"}</span>
            </summary>
            <div style={{ marginTop: 12 }} className="stack">
              {itemForm(it)}
              <form action={deleteMenuItem}><input type="hidden" name="event_id" value={ev.id} /><input type="hidden" name="id" value={it.id} /><button className="btn sm danger">Löschen</button></form>
            </div>
          </details>
        ))}
        <div className="card pad stack" style={{ borderStyle: "dashed" }}><h3>Neuer Eintrag</h3>{itemForm()}</div>
      </section>

      <section className="stack">
        <h2>Auswertung</h2>
        <div className="kpis">
          <div className="kpi"><span className="label">Bestellwert</span><b>{eur(revenue)}</b><small>{orders.length} Bestellungen, bezahlt vor Ort</small></div>
          <div className="kpi"><span className="label">Betreuer gerufen</span><b>{reqs.filter((x) => x.kind === "call").length}</b><small>{reqs.filter((x) => x.kind === "bill").length}× Rechnung angefordert</small></div>
          <div className="kpi"><span className="label">Ø Reaktionszeit</span><b>{avgMin === null ? "–" : `${avgMin.toFixed(1).replace(".", ",")} Min`}</b><small>bis „Übernehmen“</small></div>
          <div className="kpi"><span className="label">Renner</span><b style={{ fontSize: "1rem" }}>{topList[0]?.[0] ?? "–"}</b><small>{topList.slice(1, 4).map(([n, q]) => `${n} (${q})`).join(", ")}</small></div>
        </div>
        <div className="tbl-wrap"><table>
          <thead><tr><th>Zeit</th><th>Tisch</th><th>Art</th><th>Inhalt</th><th className="r">Wert</th><th>Status</th></tr></thead>
          <tbody>
            {reqs.length === 0 && <tr><td colSpan={6} className="muted">Noch keine Aufträge.</td></tr>}
            {reqs.slice(0, 200).map((x) => (
              <tr key={x.id}>
                <td className="mono">{time(x.created_at)}</td>
                <td className="tt">{tables.get(x.table_id)?.label ?? "?"} · <span className="dim">{zoneName(x.zone_id)}</span></td>
                <td>{KIND_LABEL[x.kind]}</td>
                <td>{x.items.map((i) => `${i.qty}× ${i.name}`).join(", ") || "–"}{x.note ? <span className="dim"> · „{x.note}“</span> : null}</td>
                <td className="r num">{x.total_cents ? eur(x.total_cents) : "–"}</td>
                <td>{({ new: <span className="chip warn">neu</span>, accepted: <span className="chip acc">{x.accepted_name}</span>, done: <span className="chip ok">erledigt</span>, cancelled: <span className="chip bad">storniert</span> })[x.status]}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </section>
    </>
  );
}
