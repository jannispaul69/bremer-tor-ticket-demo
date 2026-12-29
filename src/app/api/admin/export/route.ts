import { NextResponse } from "next/server";
import { can, getStaff, scopeFor, canArea } from "@/lib/staff";
import { adminDb } from "@/lib/supabase/admin";
import type { InvoiceRow } from "@/lib/invoices";

// CSV für Excel (Semikolon, UTF-8 mit BOM, deutsche Zahlen)
const cell = (v: unknown) => {
  const s = v == null ? "" : String(v);
  return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const money = (c: number | null | undefined) => ((c ?? 0) / 100).toFixed(2).replace(".", ",");
const csv = (rows: unknown[][]) => "﻿" + rows.map((r) => r.map(cell).join(";")).join("\r\n");
const berlin = (iso: string | null) => (iso ? new Date(iso).toLocaleString("de-DE", { timeZone: "Europe/Berlin" }) : "");

export async function GET(req: Request) {
  const staff = await getStaff();
  if (!staff || !can(staff, "dashboard")) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const url = new URL(req.url);
  const typ = url.searchParams.get("typ");
  const scope = scopeFor(staff, url.searchParams.get("bereich") ?? undefined);
  const db = adminDb();
  const areaName = (id: string) => staff.areas.find((a) => a.id === id)?.name ?? "";
  let rows: unknown[][] = [];
  let name = "export";

  if (typ === "bestellungen") {
    const { data } = await db.from("orders").select("order_no, area_id, status, created_at, paid_at, subtotal_cents, discount_cents, voucher_cents, total_cents, payment_method, utm_source, utm_medium, utm_campaign, channel, customers(email, first_name, last_name)").in("area_id", scope.ids).eq("status", "paid").order("paid_at").limit(50000);
    rows = [["Bestellung", "Bereich", "Bezahlt am", "Vorname", "Nachname", "E-Mail", "Warenwert", "Rabatt", "Gutschein", "Gezahlt", "Zahlart", "Quelle", "Medium", "Kampagne"],
      ...((data ?? []) as unknown as { order_no: string; area_id: string; paid_at: string; subtotal_cents: number; discount_cents: number; voucher_cents: number; total_cents: number; payment_method: string; utm_source: string; utm_medium: string; utm_campaign: string; channel: string; customers: { email: string; first_name: string; last_name: string } }[])
        .map((o) => [o.order_no, areaName(o.area_id), berlin(o.paid_at), o.customers.first_name, o.customers.last_name, o.customers.email, money(o.subtotal_cents), money(o.discount_cents), money(o.voucher_cents), money(o.total_cents), o.payment_method, o.utm_source ?? o.channel, o.utm_medium, o.utm_campaign])];
    name = "bestellungen";
  } else if (typ === "rechnungen") {
    if (!can(staff, "orders")) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    const month = url.searchParams.get("monat") ?? "";
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return NextResponse.json({ error: "monat fehlt" }, { status: 400 });
    const [y, m] = month.split("-").map(Number);
    const { data } = await db.from("invoices").select("*").in("area_id", scope.ids).gte("issued_on", `${month}-01`).lt("issued_on", m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`).order("invoice_no").limit(50000);
    const r = (i: InvoiceRow, rate: number) => i.data.rates.find((x) => x.rate === rate);
    rows = [["Nummer", "Art", "Datum", "Zu Rechnung", "Firma", "Bereich", "Bestellung", "Empfänger", "Leistungsdatum", "Bezahlt am", "Netto 19 %", "MwSt. 19 %", "Netto 7 %", "MwSt. 7 %", "Brutto", "Davon Gutschein", "Zahlart"],
      ...((data ?? []) as InvoiceRow[]).map((i) => [i.invoice_no, i.kind === "credit" ? "Storno" : "Rechnung", i.issued_on, i.data.ref_no, i.data.seller.name, areaName(i.area_id), i.data.order_no, i.data.buyer.name,
        i.data.service_dates.join(", "), i.data.paid_on, money(r(i, 19)?.net), money(r(i, 19)?.tax), money(r(i, 7)?.net), money(r(i, 7)?.tax), money(i.gross_cents), money(i.data.voucher_cents), i.data.payment_method])];
    name = `rechnungen-${month}`;
  } else if (typ === "kunden") {
    const { data } = await db.rpc("report_customers", { p_area_ids: scope.ids, p_optin_only: url.searchParams.get("optin") === "1", p_search: null, p_limit: 100000, p_offset: 0 });
    rows = [["E-Mail", "Vorname", "Nachname", "Telefon", "PLZ", "Ort", "Newsletter", "Bestellungen", "Tickets", "Umsatz", "Erstkauf", "Letzter Kauf", "Quelle"],
      ...((data ?? []) as { email: string; first_name: string; last_name: string; phone: string; zip: string; city: string; marketing_optin: boolean; orders: number; tickets: number; revenue_cents: number; first_order: string; last_order: string; first_source: string }[])
        .map((c) => [c.email, c.first_name, c.last_name, c.phone, c.zip, c.city, c.marketing_optin ? "ja" : "nein", c.orders, c.tickets, money(c.revenue_cents), berlin(c.first_order), berlin(c.last_order), c.first_source])];
    name = "kunden";
  } else if (typ === "tickets") {
    const eventId = url.searchParams.get("event");
    const { data: ev } = await db.from("events").select("id, area_id, slug").eq("id", eventId ?? "").maybeSingle();
    if (!ev || !canArea(staff, ev.area_id)) return NextResponse.json({ error: "not found" }, { status: 404 });
    const { data } = await db.from("tickets").select("ticket_no, holder_name, price_cents, addon_names, status, checked_in_at, ticket_categories(name), orders(order_no, customers(email))").eq("event_id", ev.id).order("ticket_no");
    rows = [["Ticket", "Name", "Kategorie", "Preis", "Extras", "Status", "Eingelassen", "Bestellung", "E-Mail"],
      ...((data ?? []) as unknown as { ticket_no: string; holder_name: string; price_cents: number; addon_names: string[]; status: string; checked_in_at: string | null; ticket_categories: { name: string }; orders: { order_no: string; customers: { email: string } } }[])
        .map((t) => [t.ticket_no, t.holder_name, t.ticket_categories.name, money(t.price_cents), t.addon_names.join(", "), t.status === "valid" ? "gültig" : "storniert", berlin(t.checked_in_at), t.orders.order_no, t.orders.customers.email])];
    name = `gaesteliste-${ev.slug}`;
  } else {
    return NextResponse.json({ error: "typ fehlt" }, { status: 400 });
  }
  return new NextResponse(csv(rows), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}-${new Date().toISOString().slice(0, 10)}.csv"` },
  });
}
