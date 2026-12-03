import type { Metadata } from "next";
import Link from "next/link";
import { can, requirePerm } from "@/lib/staff";
import { adminDb } from "@/lib/supabase/admin";
import { isTestMode } from "@/lib/payments";
import { openShift } from "./actions";
import { PosTerminal, type PosData } from "@/components/kasse/PosTerminal";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Abendkasse", robots: { index: false, follow: false } };

export default async function Kasse({ searchParams }: { searchParams: Promise<{ event?: string }> }) {
  const staff = await requirePerm("pos");
  const sp = await searchParams;
  const db = adminDb();
  const { data: shift } = await db.from("pos_shifts").select("*").eq("opened_by", staff.userId).is("closed_at", null).maybeSingle();

  if (!shift) {
    return (
      <div className="pos-screen">
        <div className="pos-open card pad stack">
          <div><div className="label">Abendkasse</div><h1>Kasse öffnen</h1></div>
          <p className="muted">Vor dem ersten Verkauf das Wechselgeld in der Kasse zählen und eintragen. Am Ende wird die Kasse mit einem Kassensturz geschlossen.</p>
          <form action={openShift} className="stack">
            <label className="field"><span>Haus</span>
              <select name="area_id" required defaultValue={staff.areas[0]?.id}>{staff.areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
            </label>
            <div className="grid2">
              <label className="field"><span>Kasse</span><input name="register_name" defaultValue="Kasse 1" maxLength={40} /></label>
              <label className="field"><span>Wechselgeld (€)</span><input name="opening_cash" inputMode="decimal" defaultValue="150" /></label>
            </div>
            <button className="btn pri block">Kasse öffnen</button>
          </form>
          <div className="row" style={{ gap: 8 }}>
            {can(staff, "scan") && <Link href="/einlass" className="btn sm">Scanner</Link>}
            {can(staff, "dashboard") && <Link href="/admin" className="btn sm">Verwaltung</Link>}
            {can(staff, "pos.manage") && <Link href="/admin/kasse" className="btn sm">Kassenberichte</Link>}
            <form action="/auth/logout" method="post"><button className="btn sm ghost">Abmelden</button></form>
          </div>
        </div>
      </div>
    );
  }

  const area = staff.areas.find((a) => a.id === shift.area_id);
  const { data: evs } = await db.from("events").select("id, title, starts_at, ends_at, venue")
    .eq("area_id", shift.area_id).eq("status", "published")
    .gte("starts_at", new Date(Date.now() - 12 * 3600e3).toISOString()).lte("starts_at", new Date(Date.now() + 60 * 864e5).toISOString())
    .order("starts_at").limit(30);
  const events = (evs ?? []) as { id: string; title: string; starts_at: string; ends_at: string | null; venue: string | null }[];
  const ev = events.find((e) => e.id === sp.event) ?? events[0] ?? null;

  let cats: PosData["cats"] = [];
  let addons: PosData["addons"] = [];
  if (ev) {
    const [{ data: c }, { data: av }, { data: ad }] = await Promise.all([
      db.from("ticket_categories").select("id, name, price_cents, active, sort").eq("event_id", ev.id).order("sort"),
      db.rpc("category_availability", { p_event_id: ev.id }),
      db.from("addons").select("id, name, price_cents, event_id, active, sort").eq("area_id", shift.area_id).eq("active", true).order("sort"),
    ]);
    const avail = new Map(((av ?? []) as { category_id: string; available: number }[]).map((x) => [x.category_id, x.available]));
    cats = ((c ?? []) as { id: string; name: string; price_cents: number; active: boolean }[]).filter((x) => x.active)
      .map((x) => ({ id: x.id, name: x.name, price_cents: x.price_cents, available: avail.get(x.id) ?? 0 }));
    addons = ((ad ?? []) as { id: string; name: string; price_cents: number; event_id: string | null }[])
      .filter((a) => !a.event_id || a.event_id === ev.id).map((a) => ({ id: a.id, name: a.name, price_cents: a.price_cents }));
  }

  const [{ data: sum }, { data: recent }] = await Promise.all([
    db.rpc("pos_shift_summary", { p_shift: shift.id }),
    db.from("orders").select("id, order_no, total_cents, payment_method, status, created_at, access_token, tickets(id)")
      .eq("shift_id", shift.id).in("status", ["paid", "refunded", "pending"]).order("created_at", { ascending: false }).limit(15),
  ]);

  const data: PosData = {
    shift: { id: shift.id, register: shift.register_name, area: area?.name ?? "", accent: area?.accent ?? "#C9CCD1", opened_at: shift.opened_at },
    events: events.map((e) => ({ id: e.id, title: e.title, starts_at: e.starts_at })),
    event: ev ? { id: ev.id, title: ev.title, starts_at: ev.starts_at, venue: ev.venue } : null,
    cats, addons,
    summary: sum as PosData["summary"],
    recent: ((recent ?? []) as unknown as { id: string; order_no: string; total_cents: number; payment_method: string | null; status: string; created_at: string; access_token: string; tickets: { id: string }[] }[])
      .map((o) => ({ id: o.id, order_no: o.order_no, total_cents: o.total_cents, method: o.payment_method, status: o.status, created_at: o.created_at, token: o.access_token, tickets: o.tickets.length })),
    who: staff.name ?? staff.email,
    canRefund: can(staff, "pos.refund"), canScan: can(staff, "scan"), canAdmin: can(staff, "dashboard"),
    testMode: isTestMode(),
    terminal: process.env.POS_TERMINAL || "manuell",
  };
  return <div className="pos-screen"><PosTerminal d={data} /></div>;
}
