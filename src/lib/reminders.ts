import "server-only";
import { adminDb } from "./supabase/admin";
import { siteUrl } from "./mode";
import { esc, mailButton, mailLayout, sendMail } from "./email";
import { calendarLinks, placeText } from "./calendar";
import { toCal, icsUrlFor } from "./calendar-data";
import { dateLong, time } from "./format";
import { walletNamesHtml } from "./wallet-ready";

/**
 * Erinnerungsmail vor der Veranstaltung (Standard 24 Std., je Veranstaltung einstellbar, 0 = aus).
 * Läuft täglich per Cron (/api/cron/reminders, 9 Uhr) und kann in der Verwaltung von Hand ausgelöst werden.
 * Jede Bestellung bekommt je Veranstaltung höchstens eine Erinnerung (reminder_log).
 */

type R = {
  id: string; order_no: string; access_token: string; area_id: string;
  customers: { email: string; first_name: string | null };
  areas: { name: string; accent: string; legal_entity: string | null; address: string | null; arrival: string | null; contact_email: string | null; phone: string | null };
  tickets: { ticket_no: string; holder_name: string; status: string; event_id: string; ticket_categories: { name: string } }[];
};
type E = { id: string; slug: string; title: string; subtitle: string | null; description: string | null; starts_at: string; ends_at: string | null; doors_at: string | null; venue: string | null; city: string | null; address?: string | null; status: string; min_age: number | null; areas: { name: string; legal_entity: string | null; address: string | null } };

export async function reminderMail(orderId: string, eventId: string) {
  const db = adminDb();
  const [{ data: o }, { data: e }] = await Promise.all([
    db.from("orders").select("id, order_no, access_token, area_id, customers(email, first_name), areas(name, accent, legal_entity, address, arrival, contact_email, phone), tickets(ticket_no, holder_name, status, event_id, ticket_categories(name))").eq("id", orderId).single(),
    db.from("events").select("id, slug, title, subtitle, description, starts_at, ends_at, doors_at, venue, city, address, status, min_age, areas(name, legal_entity, address)").eq("id", eventId).single(),
  ]);
  if (!o || !e) return null;
  const r = o as unknown as R, ev = e as unknown as E;
  const tickets = r.tickets.filter((t) => t.event_id === eventId && t.status === "valid");
  if (!tickets.length) return null;
  const link = `${siteUrl()}/bestellung/${r.id}?t=${r.access_token}`;
  const cal = calendarLinks(toCal(ev), icsUrlFor(ev.slug));
  const calLine = cal.filter((c) => ["apple", "google", "outlook"].includes(c.key)).map((c) => `<a href="${c.href}" style="color:#141518">${c.label}</a>`).join(" · ");
  const when = `${dateLong(ev.starts_at)}, ${time(ev.starts_at)} Uhr`;
  const wallet = walletNamesHtml();
  const html = mailLayout(`
    <div style="font-size:12px;color:#6b6e75;text-transform:uppercase;letter-spacing:.06em">${esc(r.areas.name)}</div>
    <h2 style="margin:4px 0 8px">Bald geht's los: ${esc(ev.title)}</h2>
    <p>Hallo${r.customers.first_name ? ` ${esc(r.customers.first_name)}` : ""}, wir freuen uns auf dich! Hier ist alles Wichtige auf einen Blick.</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:14px 0;background:#f7f7f8;border-radius:10px">
      <tr><td style="padding:12px 14px;font-size:14px;line-height:1.7">
        <b>Wann:</b> ${esc(when)}${ev.doors_at ? ` · Einlass ${time(ev.doors_at)} Uhr` : ""}<br>
        <b>Wo:</b> ${esc(placeText(ev.venue, ev.address || r.areas.address, ev.city))}<br>
        <b>Deine Tickets:</b> ${tickets.length} (${tickets.map((t) => `${esc(t.holder_name)}, ${esc(t.ticket_categories.name)}`).join("; ")})
        ${ev.min_age ? `<br><b>Mindestalter:</b> ${ev.min_age} Jahre, bitte Ausweis mitbringen` : ""}
      </td></tr></table>
    <p style="margin:18px 0 6px">${mailButton(link, "Tickets öffnen")}</p>
    ${wallet ? `<p style="font-size:14px;color:#444">Tipp: Speichere die Tickets vorher in ${wallet}, dann hast du sie am Einlass auch ohne Netz.</p>` : ""}
    ${r.areas.arrival ? `<h3 style="margin:18px 0 6px;font-size:15px">Anfahrt</h3><p style="font-size:14px;color:#444">${esc(r.areas.arrival).replace(/\n/g, "<br>")}</p>` : ""}
    <p style="font-size:13px;color:#666;margin-top:16px">In den Kalender: ${calLine}</p>
    ${r.areas.contact_email || r.areas.phone ? `<p style="font-size:13px;color:#666">Fragen? ${[r.areas.contact_email, r.areas.phone].filter(Boolean).map((x) => esc(x!)).join(" · ")}</p>` : ""}`,
    { preheader: `${ev.title}: ${when}. Deine Tickets und alle Infos.`, accent: r.areas.accent });
  return { to: r.customers.email, subject: `Erinnerung: ${ev.title} am ${dateLong(ev.starts_at)}`, html, areaId: r.area_id };
}

/** Fällige Erinnerungen senden. Gibt die Anzahl gesendeter Mails zurück. */
export async function sendDueReminders(slackHours = 12) {
  const db = adminDb();
  const { data, error } = await db.rpc("due_reminders", { p_slack_hours: slackHours });
  if (error) throw new Error(error.message);
  let sent = 0;
  for (const d of (data ?? []) as { order_id: string; event_id: string }[]) {
    // Erst eintragen (verhindert Doppelversand, wenn zwei Läufe gleichzeitig starten), dann senden
    const { error: dup } = await db.from("reminder_log").insert({ order_id: d.order_id, event_id: d.event_id });
    if (dup) continue;
    const m = await reminderMail(d.order_id, d.event_id);
    if (!m) continue;
    const res = await sendMail(m.to, m.subject, m.html, { kind: "reminder", areaId: m.areaId, refId: d.order_id });
    if (res.ok) sent++;
  }
  return sent;
}
