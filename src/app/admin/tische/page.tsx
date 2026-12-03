import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Phone } from "lucide-react";
import { can, canArea, requirePerm, scopeFor } from "@/lib/staff";
import { adminDb } from "@/lib/supabase/admin";
import { AreaFilter } from "@/components/admin/AreaFilter";
import { dateLong, eur, int, time } from "@/lib/format";
import { RES_STATUS, type Reservation } from "@/lib/tables";
import type { VipTable, VipZone } from "@/lib/vip";
import { addManual, fillZone, saveOffers, setReservation, setTableBooking } from "./actions";

type Ev = { id: string; title: string; slug: string; starts_at: string; status: string; area_id: string; table_booking: boolean };
type Offer = { table_id: string; min_spend_cents: number; deposit_cents: number; active: boolean };
const price = (c: number) => (c / 100).toFixed(2).replace(".", ",");
const ACTIVE = ["pending", "confirmed", "arrived"];

export default async function AdminTables({ searchParams }: { searchParams: Promise<{ bereich?: string; event?: string; ok?: string }> }) {
  const staff = await requirePerm("tables");
  const sp = await searchParams;
  const db = adminDb();
  if (sp.event) return <EventTables staff={staff} eventId={sp.event} ok={sp.ok} bereich={sp.bereich} />;

  const scope = scopeFor(staff, sp.bereich);
  const [{ data: evs }, { data: res }, { data: tbl }] = await Promise.all([
    db.from("events").select("id, title, slug, starts_at, status, area_id, table_booking").in("area_id", scope.ids).neq("status", "cancelled")
      .gte("starts_at", new Date(Date.now() - 86400e3).toISOString()).order("starts_at").limit(80),
    db.from("table_reservations").select("event_id, status, guests, deposit_cents, min_spend_cents").in("area_id", scope.ids).in("status", ACTIVE),
    db.from("vip_tables").select("area_id").in("area_id", scope.ids).eq("active", true),
  ]);
  const tablesPerArea = ((tbl ?? []) as { area_id: string }[]).reduce<Record<string, number>>((m, t) => ((m[t.area_id] = (m[t.area_id] || 0) + 1), m), {});
  const stats = ((res ?? []) as Pick<Reservation, "event_id" | "status" | "guests" | "deposit_cents" | "min_spend_cents">[]).reduce<Record<string, { n: number; guests: number; dep: number; min: number }>>((m, r) => {
    const s = (m[r.event_id] ??= { n: 0, guests: 0, dep: 0, min: 0 });
    s.n++; s.guests += r.guests; s.min += r.min_spend_cents; if (r.status !== "pending") s.dep += r.deposit_cents;
    return m;
  }, {});
  const events = ((evs ?? []) as Ev[]).filter((e) => tablesPerArea[e.area_id]);
  const area = (id: string) => staff.areas.find((a) => a.id === id);
  return (
    <>
      <div><h1>Tischreservierungen</h1><p className="muted">Tische mit Mindestverzehr je Veranstaltung. Gäste buchen im Shop und zahlen eine Anzahlung, die vor Ort angerechnet wird.</p></div>
      <AreaFilter staff={staff} path="/admin/tische" current={sp.bereich} />
      {events.length === 0 ? (
        <div className="card pad stack">
          <p className="muted">Keine kommenden Veranstaltungen in Häusern mit Tischen.</p>
          {can(staff, "vip.manage") && <Link className="btn" href="/admin/vip?ansicht=tische" style={{ alignSelf: "flex-start" }}>Ecken und Tische anlegen</Link>}
        </div>
      ) : (
        <div className="tbl-wrap"><table>
          <thead><tr><th>Datum</th><th>Veranstaltung</th>{!scope.selected && <th>Bereich</th>}<th>Online</th><th className="r">Reserviert</th><th className="r">Gäste</th><th className="r">Mindestverzehr</th><th className="r">Anzahlungen</th></tr></thead>
          <tbody>
            {events.map((e) => {
              const st = stats[e.id];
              return (
                <tr key={e.id}>
                  <td>{dateLong(e.starts_at)}, {time(e.starts_at)}</td>
                  <td className="tt"><Link href={`/admin/tische?event=${e.id}${sp.bereich ? `&bereich=${sp.bereich}` : ""}`}>{e.title}</Link>{e.status === "draft" && <span className="chip" style={{ marginLeft: 6 }}>Entwurf</span>}</td>
                  {!scope.selected && <td><i className="dot" style={{ background: area(e.area_id)?.accent, marginRight: 6 }} />{area(e.area_id)?.name}</td>}
                  <td>{e.table_booking ? <span className="chip ok">buchbar</span> : <span className="chip">aus</span>}</td>
                  <td className="r num">{st?.n ?? 0} / {tablesPerArea[e.area_id]}</td>
                  <td className="r num">{st ? int(st.guests) : "–"}</td>
                  <td className="r num">{st ? eur(st.min) : "–"}</td>
                  <td className="r num">{st?.dep ? eur(st.dep) : "–"}</td>
                </tr>
              );
            })}
          </tbody>
        </table></div>
      )}
    </>
  );
}

async function EventTables({ staff, eventId, ok, bereich }: { staff: Awaited<ReturnType<typeof requirePerm>>; eventId: string; ok?: string; bereich?: string }) {
  if (!/^[0-9a-f-]{36}$/i.test(eventId)) notFound();
  const db = adminDb();
  const { data: evd } = await db.from("events").select("id, title, slug, starts_at, status, area_id, table_booking").eq("id", eventId).maybeSingle();
  const ev = evd as Ev | null;
  if (!ev || !canArea(staff, ev.area_id)) notFound();
  const manage = can(staff, "vip.manage");
  const [{ data: z }, { data: t }, { data: o }, { data: r }, { data: v }] = await Promise.all([
    db.from("vip_zones").select("*").eq("area_id", ev.area_id).eq("active", true).order("sort"),
    db.from("vip_tables").select("*").eq("area_id", ev.area_id).eq("active", true).order("sort").order("label"),
    db.from("event_table_offers").select("*").eq("event_id", ev.id),
    db.from("table_reservations").select("*, orders(order_no, status, expires_at)").eq("event_id", ev.id).order("created_at"),
    db.from("vip_requests").select("table_id, total_cents").eq("event_id", ev.id).eq("kind", "order").neq("status", "cancelled"),
  ]);
  const zones = (z ?? []) as VipZone[];
  const tables = (t ?? []) as (VipTable & { min_spend_cents: number; deposit_cents: number; bookable: boolean })[];
  const offers = new Map(((o ?? []) as Offer[]).map((x) => [x.table_id, x]));
  const offer = (tb: (typeof tables)[number]) => offers.get(tb.id) ?? { table_id: tb.id, min_spend_cents: tb.min_spend_cents, deposit_cents: tb.deposit_cents, active: tb.bookable };
  type Res = Reservation & { orders: { order_no: string; status: string; expires_at: string } | null };
  const all = (r ?? []) as Res[];
  // offene Anzahlung, deren Zahlung abgelaufen ist, zählt nicht mehr
  const live = all.filter((x) => x.status === "confirmed" || x.status === "arrived" || (x.status === "pending" && x.orders?.status === "pending" && new Date(x.orders.expires_at).getTime() > Date.now()));
  const resOf = (tid: string) => live.find((x) => x.table_id === tid);
  const spent = ((v ?? []) as { table_id: string; total_cents: number }[]).reduce<Record<string, number>>((m, x) => ((m[x.table_id] = (m[x.table_id] || 0) + x.total_cents), m), {});
  const free = tables.filter((tb) => !resOf(tb.id));
  const area = staff.areas.find((a) => a.id === ev.area_id);
  const ret = `/admin/tische${bereich ? `?bereich=${bereich}` : ""}`;
  const totalMin = live.reduce((s, x) => s + x.min_spend_cents, 0);
  const totalDep = live.filter((x) => x.status !== "pending").reduce((s, x) => s + x.deposit_cents, 0);
  const hidden = { name: "event_id", value: ev.id, type: "hidden" } as const;

  return (
    <>
      <Link href={ret} className="dim row" style={{ gap: 6, textDecoration: "none", fontSize: ".88rem" }}><ArrowLeft size={15} />Tischreservierungen</Link>
      <div className="row between">
        <div>
          <div className="label"><i className="dot" style={{ background: area?.accent, marginRight: 6 }} />{area?.name} · Tische</div>
          <h1>{ev.title}</h1>
          <p className="muted">{dateLong(ev.starts_at)}, {time(ev.starts_at)} Uhr</p>
        </div>
        {ev.table_booking && ev.status === "published" && <Link className="btn" href={`/veranstaltung/${ev.slug}/tisch`} target="_blank">Im Shop ansehen</Link>}
      </div>
      {ok === "belegt" && <div className="notice bad">Dieser Tisch ist schon reserviert.</div>}
      {ok === "eingetragen" && <div className="notice ok">Reservierung eingetragen.</div>}
      {ok === "preise" && <div className="notice ok">Gespeichert.</div>}

      <div className="kpis">
        <div className="kpi"><span className="label">Reserviert</span><b>{live.length} / {tables.length}</b><small>{live.reduce((s, x) => s + x.guests, 0)} Gäste</small></div>
        <div className="kpi"><span className="label">Mindestverzehr</span><b>{eur(totalMin)}</b><small>Summe aller Tische</small></div>
        <div className="kpi"><span className="label">Anzahlungen</span><b>{eur(totalDep)}</b><small>online bezahlt, vor Ort anrechnen</small></div>
        <div className="kpi"><span className="label">Verzehr bisher</span><b>{eur(Object.values(spent).reduce((a, b) => a + b, 0))}</b><small>Bestellungen über den VIP-Service</small></div>
      </div>

      {manage && (
        <section className="card pad row between">
          <div><b>Online-Reservierung im Shop</b><div className="muted" style={{ fontSize: ".86rem" }}>{ev.table_booking ? "Gäste können Tische auf der Veranstaltungsseite buchen." : "Aus: Tische nur von Hand eintragen."}</div></div>
          <form action={setTableBooking}><input {...hidden} /><input type="hidden" name="on" value={ev.table_booking ? "0" : "1"} />
            <button className={`btn ${ev.table_booking ? "" : "pri"}`}>{ev.table_booking ? "Ausschalten" : "Einschalten"}</button></form>
        </section>
      )}
      {zones.length === 0 && <div className="notice">Für {area?.name} sind noch keine Ecken und Tische angelegt. {manage && <Link href="/admin/vip?ansicht=tische">Jetzt anlegen</Link>}</div>}

      <section className="stack">
        <h2>Belegung</h2>
        {zones.map((zz) => (
          <div key={zz.id} className="stack">
            <h3>{zz.name}</h3>
            <div className="tbl-wrap"><table>
              <thead><tr><th>Tisch</th><th>Gast</th><th className="r">Pers.</th><th className="r">Mindestverzehr</th><th className="r">Anzahlung</th><th className="r">Verzehr bisher</th><th>Status</th><th></th></tr></thead>
              <tbody>
                {tables.filter((tb) => tb.zone_id === zz.id).map((tb) => {
                  const x = resOf(tb.id);
                  const of = offer(tb);
                  const sp = spent[tb.id] || 0;
                  return (
                    <tr key={tb.id}>
                      <td className="tt">{tb.label}{tb.seats ? <span className="dim"> · {tb.seats} Pl.</span> : null}</td>
                      {x ? (
                        <>
                          <td><b>{x.name}</b>{x.phone && <> · <a href={`tel:${x.phone}`} className="dim"><Phone size={12} /> {x.phone}</a></>}
                            {x.note && <div className="dim" style={{ fontSize: ".8rem" }}>„{x.note}“</div>}
                            {x.internal_note && <div className="dim" style={{ fontSize: ".8rem" }}>intern: {x.internal_note}</div>}
                            {x.order_id && x.orders && <div style={{ fontSize: ".78rem" }}><Link href={`/admin/bestellungen/${x.order_id}`}>{x.orders.order_no}</Link></div>}
                            {x.source === "manual" && <div className="dim" style={{ fontSize: ".78rem" }}>von Hand eingetragen</div>}</td>
                          <td className="r num">{x.guests}</td>
                          <td className="r num">{eur(x.min_spend_cents)}</td>
                          <td className="r num">{x.deposit_cents ? <>{eur(x.deposit_cents)}{x.status === "pending" && <div className="dim" style={{ fontSize: ".75rem" }}>offen</div>}</> : "–"}</td>
                          <td className="r num">{sp ? eur(sp) : "–"}{x.min_spend_cents > 0 && <div className="dim" style={{ fontSize: ".75rem" }}>{sp >= x.min_spend_cents ? "erreicht" : `noch ${eur(x.min_spend_cents - sp)}`}</div>}</td>
                          <td><span className={`chip ${x.status === "arrived" ? "ok" : x.status === "pending" ? "warn" : "acc"}`}>{RES_STATUS[x.status]}</span></td>
                          <td>
                            <div className="row" style={{ gap: 6 }}>
                              {x.status === "confirmed" && <form action={setReservation}><input {...hidden} /><input type="hidden" name="id" value={x.id} /><input type="hidden" name="to" value="arrived" /><button className="btn sm pri">Angekommen</button></form>}
                              {x.status === "arrived" && <form action={setReservation}><input {...hidden} /><input type="hidden" name="id" value={x.id} /><input type="hidden" name="to" value="confirmed" /><button className="btn sm">Zurück</button></form>}
                              {x.status !== "pending" && <form action={setReservation}><input {...hidden} /><input type="hidden" name="id" value={x.id} /><input type="hidden" name="to" value="cancelled" /><button className="btn sm danger">Stornieren</button></form>}
                            </div>
                          </td>
                        </>
                      ) : (
                        <>
                          <td className="dim">frei</td><td></td>
                          <td className="r num dim">{eur(of.min_spend_cents)}</td>
                          <td className="r num dim">{of.deposit_cents ? eur(of.deposit_cents) : "–"}</td>
                          <td className="r num">{sp ? eur(sp) : "–"}</td>
                          <td>{of.active ? <span className="chip">online buchbar</span> : <span className="chip">nur von Hand</span>}</td><td></td>
                        </>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table></div>
          </div>
        ))}
        <p className="dim" style={{ fontSize: ".8rem" }}>Stornieren gibt den Tisch frei. Eine online bezahlte Anzahlung wird dabei nicht automatisch erstattet: bei Bedarf in der Bestellung erstatten. „Verzehr bisher“ zählt die Bestellungen, die über den Tisch-QR-Code im VIP-Service aufgegeben wurden.</p>
      </section>

      {free.length > 0 && (
        <section className="card pad stack">
          <h3>Reservierung von Hand eintragen</h3>
          <form action={addManual} className="stack">
            <input {...hidden} />
            <div className="grid3">
              <label className="field"><span>Tisch *</span><select name="table_id" required>{free.map((tb) => <option key={tb.id} value={tb.id}>{tb.label} · {zones.find((zz) => zz.id === tb.zone_id)?.name}</option>)}</select></label>
              <label className="field"><span>Name *</span><input name="name" required placeholder="z. B. Firma Nordlicht" /></label>
              <label className="field"><span>Personen *</span><input name="guests" type="number" min={1} max={100} defaultValue={4} required /></label>
              <label className="field"><span>Telefon</span><input name="phone" type="tel" /></label>
              <label className="field"><span>E-Mail</span><input name="email" type="email" /></label>
              <label className="field"><span>Mindestverzehr € (leer = Tischpreis)</span><input name="min" inputMode="decimal" /></label>
            </div>
            <div className="grid2">
              <label className="field"><span>Wünsche des Gastes</span><input name="note" /></label>
              <label className="field"><span>Interne Notiz</span><input name="internal_note" placeholder="z. B. zahlt vor Ort, Stammgast" /></label>
            </div>
            <button className="btn pri" style={{ alignSelf: "flex-start" }}>Eintragen</button>
          </form>
        </section>
      )}

      {manage && tables.length > 0 && (
        <section className="card pad stack">
          <div><h3>Preise und Online-Buchbarkeit</h3><p className="muted" style={{ fontSize: ".86rem" }}>Gilt nur für diese Veranstaltung. Mit „als Standard speichern“ werden die Werte für künftige Veranstaltungen im {area?.name} vorgeschlagen.</p></div>
          {zones.length > 0 && (
            <div className="stack" style={{ gap: 6 }}>
              {zones.map((zz) => (
                <form key={zz.id} action={fillZone} className="row" style={{ gap: 8, alignItems: "flex-end" }}>
                  <input {...hidden} /><input type="hidden" name="zone_id" value={zz.id} />
                  <span style={{ minWidth: 160 }}><b>{zz.name}</b><br /><span className="dim" style={{ fontSize: ".8rem" }}>alle Tische gleich</span></span>
                  <label className="field"><span>Mindestverzehr €</span><input name="min" inputMode="decimal" style={{ width: 110 }} /></label>
                  <label className="field"><span>Anzahlung €</span><input name="dep" inputMode="decimal" style={{ width: 110 }} /></label>
                  <button className="btn sm">Übernehmen</button>
                </form>
              ))}
            </div>
          )}
          <form action={saveOffers} className="stack">
            <input {...hidden} />
            <div className="tbl-wrap keep"><table>
              <thead><tr><th>Tisch</th><th>Ecke</th><th className="r">Mindestverzehr €</th><th className="r">Anzahlung €</th><th>Online buchbar</th></tr></thead>
              <tbody>
                {tables.map((tb) => {
                  const of = offer(tb);
                  return (
                    <tr key={tb.id}>
                      <td>{tb.label}<input type="hidden" name="table_id" value={tb.id} /></td>
                      <td className="dim">{zones.find((zz) => zz.id === tb.zone_id)?.name}</td>
                      <td className="r"><input name={`min_${tb.id}`} inputMode="decimal" defaultValue={price(of.min_spend_cents)} style={{ width: 100, textAlign: "right" }} aria-label={`Mindestverzehr ${tb.label}`} /></td>
                      <td className="r"><input name={`dep_${tb.id}`} inputMode="decimal" defaultValue={price(of.deposit_cents)} style={{ width: 100, textAlign: "right" }} aria-label={`Anzahlung ${tb.label}`} /></td>
                      <td><input type="checkbox" name={`on_${tb.id}`} defaultChecked={of.active} aria-label={`${tb.label} online buchbar`} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table></div>
            <div className="row"><label className="check"><input type="checkbox" name="as_default" /> auch als Standard für {area?.name} speichern</label><button className="btn pri">Speichern</button></div>
          </form>
        </section>
      )}
    </>
  );
}
