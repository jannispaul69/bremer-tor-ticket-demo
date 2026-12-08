import Link from "next/link";
import { requireStaff, scopeFor } from "@/lib/staff";
import { adminDb } from "@/lib/supabase/admin";
import { AreaFilter } from "@/components/admin/AreaFilter";
import { PeriodFilter, periodRange } from "@/components/admin/Period";
import { dateLong, eur, eur0, int } from "@/lib/format";
import { ACTIONS } from "@/components/admin/nav";
import { Gift, ShoppingBag, Sparkles, Ticket, TrendingUp } from "lucide-react";

type Overview = {
  orders: number; revenue_cents: number; paid_cents: number; ticket_cents: number; addon_cents: number; voucher_sold_cents: number; voucher_redeemed_cents: number;
  discount_cents: number; tickets: number; new_customers: number;
  by_area: { area_id: string; name: string; accent: string; revenue_cents: number; orders: number }[];
  by_channel: { channel: string; orders: number; revenue_cents: number }[];
  by_payment: { method: string; orders: number }[];
  by_day: { day: string; revenue_cents: number; orders: number }[];
  top_addons: { name: string; quantity: number; revenue_cents: number }[];
};

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ bereich?: string; zeitraum?: string }> }) {
  const staff = await requireStaff();
  const sp = await searchParams;
  const scope = scopeFor(staff, sp.bereich);
  const range = periodRange(sp.zeitraum);
  const db = adminDb();
  const [{ data: ov, error }, { data: evs }] = await Promise.all([
    db.rpc("report_overview", { p_area_ids: scope.ids, p_from: range.from, p_to: range.to }),
    db.rpc("report_events", { p_area_ids: scope.ids }),
  ]);
  if (error) throw error;
  const o = ov as Overview;
  const upcoming = ((evs ?? []) as { event_id: string; area_id: string; title: string; starts_at: string; status: string; capacity: number; sold: number; checked_in: number; revenue_cents: number }[])
    .filter((e) => new Date(e.starts_at).getTime() > Date.now() - 6 * 3600e3 && e.status !== "draft").reverse().slice(0, 8);
  const maxDay = Math.max(1, ...o.by_day.map((d) => d.revenue_cents));
  const days: { day: string; revenue_cents: number }[] = [];
  for (let i = range.days - 1; i >= 0; i--) {
    const d = new Date(Date.now() - i * 864e5).toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
    days.push(o.by_day.find((x) => x.day === d) ?? { day: d, revenue_cents: 0 });
  }
  const quick = ACTIONS.filter((a) => staff.perms.includes(a.perm)).slice(0, 4);
  const h = Number(new Date().toLocaleString("de-DE", { hour: "numeric", hour12: false, timeZone: "Europe/Berlin" }));
  const hello = h < 11 ? "Guten Morgen" : h < 18 ? "Hallo" : "Guten Abend";
  const areaName = (id: string) => staff.areas.find((a) => a.id === id)?.name ?? "";

  return (
    <>
      <div className="ad-hello">
        <div><h1>{hello}, {(staff.name ?? "").split(" ")[0] || "willkommen"}</h1><p>{scope.label} · letzte {range.days === 365 ? "12 Monate" : `${range.days} Tage`}</p></div>
        <PeriodFilter path="/admin" current={range.key} bereich={sp.bereich} />
      </div>

      {quick.length > 0 && (
        <div className="ad-quick" aria-label="Schnellzugriff">
          {quick.map((a) => (
            <Link key={a.href} href={a.href}><span className="q-ico"><a.Icon size={20} strokeWidth={1.9} /></span><span><b>{a.label}</b><small>{a.desc}</small></span></Link>
          ))}
        </div>
      )}

      <AreaFilter staff={staff} path="/admin" current={sp.bereich} extra={{ zeitraum: sp.zeitraum }} />

      <div className="kpis">
        <Kpi Icon={TrendingUp} label="Umsatz" value={eur0(o.revenue_cents)} hint="Tickets, Pakete und Extras, nach Rabatt" />
        <Kpi Icon={Ticket} label="Verkaufte Tickets" value={int(o.tickets)} hint={`${int(o.orders)} Bestellungen`} />
        <Kpi Icon={ShoppingBag} label="Ø pro Bestellung" value={eur(o.orders ? o.revenue_cents / o.orders : 0)} hint={`${int(o.new_customers)} neue Kunden`} />
        <Kpi Icon={Sparkles} label="Extras" value={eur0(o.addon_cents)} hint={`${o.revenue_cents ? Math.round((o.addon_cents / o.revenue_cents) * 100) : 0} % vom Umsatz`} />
        <Kpi Icon={Gift} label="Gutscheine verkauft" value={eur0(o.voucher_sold_cents)} hint={`${eur0(o.voucher_redeemed_cents)} eingelöst`} />
      </div>

      <div className="card pad stack">
        <div className="row between"><h3>Umsatz je Tag</h3><span className="dim" style={{ fontSize: ".8rem" }}>{dateLong(days[0].day)} bis heute</span></div>
        <div className="bars" aria-label="Umsatz je Tag">{days.map((d) => <i key={d.day} title={`${d.day}: ${eur(d.revenue_cents)}`} style={{ height: `${(d.revenue_cents / maxDay) * 100}%` }} />)}</div>
      </div>

      <div className="grid2">
        {!scope.selected && o.by_area.length > 1 && (
          <div className="card pad stack">
            <h3>Je Haus</h3>
            <div className="tbl-wrap keep"><table><thead><tr><th>Haus</th><th className="r">Bestellungen</th><th className="r">Umsatz</th></tr></thead>
              <tbody>{o.by_area.map((a) => {
                const slug = staff.areas.find((x) => x.id === a.area_id)?.slug;
                return <tr key={a.area_id}><td><Link href={`/admin?bereich=${slug}&zeitraum=${range.key}`}><i className="dot" style={{ background: a.accent, marginRight: 8 }} />{a.name}</Link></td><td className="r num">{int(a.orders)}</td><td className="r num">{eur0(a.revenue_cents)}</td></tr>;
              })}</tbody></table></div>
          </div>
        )}
        <div className="card pad stack">
          <h3>Woher die Bestellungen kommen</h3>
          {o.by_channel.length === 0 ? <p className="muted">Noch keine Daten.</p> : (
            <div className="tbl-wrap keep"><table><thead><tr><th>Quelle</th><th className="r">Bestellungen</th><th className="r">Umsatz</th></tr></thead>
              <tbody>{o.by_channel.map((c) => <tr key={c.channel}><td>{c.channel}</td><td className="r num">{int(c.orders)}</td><td className="r num">{eur0(c.revenue_cents)}</td></tr>)}</tbody></table></div>
          )}
        </div>
        <div className="card pad stack">
          <h3>Beliebteste Extras</h3>
          {o.top_addons.length === 0 ? <p className="muted">Noch keine Extras verkauft.</p> : (
            <div className="tbl-wrap keep"><table><thead><tr><th>Extra</th><th className="r">Menge</th><th className="r">Umsatz</th></tr></thead>
              <tbody>{o.top_addons.map((a) => <tr key={a.name}><td>{a.name}</td><td className="r num">{int(a.quantity)}</td><td className="r num">{eur0(a.revenue_cents)}</td></tr>)}</tbody></table></div>
          )}
        </div>
        <div className="card pad stack">
          <h3>Zahlarten</h3>
          {o.by_payment.length === 0 ? <p className="muted">Noch keine Daten.</p> : o.by_payment.map((p) => <div className="sumline" key={p.method}><span>{p.method}</span><span className="num">{int(p.orders)}</span></div>)}
        </div>
      </div>

      <div className="card pad stack">
        <div className="row between"><h3>Nächste Veranstaltungen</h3><Link className="btn sm" href={`/admin/veranstaltungen${sp.bereich ? `?bereich=${sp.bereich}` : ""}`}>Alle ansehen</Link></div>
        <div className="tbl-wrap"><table><thead><tr><th>Datum</th><th>Veranstaltung</th>{!scope.selected && <th>Bereich</th>}<th>Auslastung</th><th className="r">Verkauft</th><th className="r">Umsatz</th></tr></thead>
          <tbody>{upcoming.map((e) => (
            <tr key={e.event_id}><td>{dateLong(e.starts_at)}</td><td className="tt"><Link href={`/admin/veranstaltungen/${e.event_id}`}>{e.title}</Link></td>{!scope.selected && <td>{areaName(e.area_id)}</td>}
              <td><div className="bar"><i style={{ width: `${e.capacity ? Math.min(100, (e.sold / e.capacity) * 100) : 0}%` }} /></div></td>
              <td className="r num">{int(e.sold)} / {int(e.capacity)}</td><td className="r num">{eur0(e.revenue_cents)}</td></tr>
          ))}</tbody></table></div>
      </div>
    </>
  );
}

function Kpi({ Icon, label, value, hint }: { Icon: React.ComponentType<{ size?: number; strokeWidth?: number }>; label: string; value: string; hint: string }) {
  return (
    <div className="kpi">
      <div className="row between" style={{ flexWrap: "nowrap" }}><span className="label">{label}</span><span className="ad-kpi-ico"><Icon size={17} strokeWidth={1.9} /></span></div>
      <b>{value}</b><small>{hint}</small>
    </div>
  );
}
