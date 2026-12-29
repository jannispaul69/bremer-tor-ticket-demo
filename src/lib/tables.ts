import "server-only";
import { adminDb } from "./supabase/admin";
import { siteUrl } from "./mode";
import { dateTime, eur } from "./format";

// Tischreservierung mit Mindestverzehr. Tische = VIP-Tische des Hauses (Ecken und Tische unter VIP-Service).
// Anzahlung wird online bezahlt und vor Ort auf den Verzehr angerechnet. Ohne Anzahlung ist die Reservierung sofort bestätigt.

export type EventTable = {
  table_id: string; label: string; seats: number | null; description: string | null; zone_id: string; zone_name: string; zone_sort: number; sort: number;
  min_spend_cents: number; deposit_cents: number; available: boolean;
  kind: "table" | "lounge"; images: string[]; conditions: string | null; rent_cents: number; booking_mode: "online" | "request";
};
export type Reservation = {
  id: string; event_id: string; area_id: string; table_id: string; order_id: string | null; customer_id: string | null; name: string; email: string | null;
  phone: string | null; guests: number; note: string | null; min_spend_cents: number; deposit_cents: number;
  status: "pending" | "confirmed" | "arrived" | "cancelled"; source: "shop" | "manual"; internal_note: string | null; created_at: string;
};
export const RES_STATUS: Record<Reservation["status"], string> = { pending: "Anzahlung offen", confirmed: "bestätigt", arrived: "angekommen", cancelled: "storniert" };

export async function eventTables(eventId: string): Promise<EventTable[]> {
  const { data, error } = await adminDb().rpc("event_tables", { p_event_id: eventId });
  if (error) { console.error("[tische]", error.message); return []; }
  return (data ?? []) as EventTable[];
}

/** Gruppiert nach Ecke, in der Reihenfolge der Ecken. */
export function byZone(list: EventTable[]) {
  const m = new Map<string, { id: string; name: string; tables: EventTable[] }>();
  for (const t of list) {
    if (!m.has(t.zone_id)) m.set(t.zone_id, { id: t.zone_id, name: t.zone_name, tables: [] });
    m.get(t.zone_id)!.tables.push(t);
  }
  return [...m.values()];
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

type ResMail = Reservation & { vip_tables: { label: string; vip_zones: { name: string } }; events: { title: string; starts_at: string; doors_at: string | null; venue: string | null } };

/** Reservierung zur Bestellung (für Bestätigungsseite und E-Mail). */
export async function reservationForOrder(orderId: string) {
  const { data } = await adminDb().from("table_reservations")
    .select("*, vip_tables(label, vip_zones(name)), events(title, starts_at, doors_at, venue)").eq("order_id", orderId).maybeSingle();
  return (data as ResMail | null) ?? null;
}

export function reservationMail(r: ResMail, o: { id: string; access_token: string; order_no: string; area_name: string; first_name: string | null; legal?: string }) {
  const link = `${siteUrl()}/bestellung/${o.id}?t=${o.access_token}`;
  const rest = Math.max(r.min_spend_cents - r.deposit_cents, 0);
  return {
    subject: `Tisch reserviert: ${r.events.title}`,
    html: `<div style="font-family:system-ui,sans-serif;max-width:560px;margin:auto;color:#141518">
      <h2>Dein Tisch ist reserviert${o.first_name ? `, ${esc(o.first_name)}` : ""}!</h2>
      <p><b>${esc(r.events.title)}</b><br>${esc(dateTime(r.events.starts_at))}${r.events.venue ? ` · ${esc(r.events.venue)}` : ""}</p>
      <table style="width:100%;border-collapse:collapse">
        <tr><td style="padding:4px 0;color:#666">Tisch</td><td style="text-align:right">${esc(r.vip_tables.label)} · ${esc(r.vip_tables.vip_zones.name)}</td></tr>
        <tr><td style="padding:4px 0;color:#666">Personen</td><td style="text-align:right">${r.guests}</td></tr>
        <tr><td style="padding:4px 0;color:#666">Mindestverzehr</td><td style="text-align:right">${eur(r.min_spend_cents)}</td></tr>
        ${r.deposit_cents ? `<tr><td style="padding:4px 0;color:#666">Anzahlung bezahlt</td><td style="text-align:right">${eur(r.deposit_cents)}</td></tr>
        <tr><td style="padding:4px 0;color:#666">Noch vor Ort zu verzehren</td><td style="text-align:right">${eur(rest)}</td></tr>` : ""}
      </table>
      <p style="font-size:14px">Die Anzahlung wird vor Ort voll auf euren Verzehr angerechnet. Der Tisch ist ab Einlass für euch reserviert${r.events.doors_at ? ` (${esc(dateTime(r.events.doors_at))})` : ""}.
      Eintrittskarten sind nicht enthalten, sofern nicht anders angegeben.</p>
      <p><a href="${link}" style="display:inline-block;background:#141518;color:#fff;padding:12px 18px;border-radius:8px;text-decoration:none">Reservierung ansehen</a></p>
      <p style="color:#666;font-size:13px">Bestellung ${o.order_no} bei ${esc(o.area_name)} · Bremer Tor Tickets</p>${o.legal ?? ""}</div>`,
  };
}
