import "server-only";
import { adminDb } from "./supabase/admin";
import { sendMail } from "./email";
import { siteUrl } from "./mode";
import { dateTime } from "./format";

// Warteliste bei ausverkauften Veranstaltungen.
// Werden Plätze frei (Reservierung verfällt, Storno, Kontingent erhöht), bekommen die Wartenden der Reihe nach eine E-Mail:
// Wer vorne steht und mit seiner Anzahl hineinpasst, wird informiert und hat 12 Stunden Vorrang. Gekauft wird ganz normal im Shop.

export type WaitlistEntry = {
  id: string; event_id: string; area_id: string; category_id: string | null; email: string; name: string | null; phone: string | null;
  quantity: number; status: "waiting" | "notified" | "bought" | "cancelled"; token: string; notified_at: string | null; notify_count: number; created_at: string;
};
type Due = { id: string; email: string; name: string | null; quantity: number; token: string; event_title: string; event_slug: string; starts_at: string; category: string | null };

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

export function waitlistMail(d: Due) {
  const link = `${siteUrl()}/veranstaltung/${d.event_slug}?warteliste=${d.token}`;
  const off = `${siteUrl()}/warteliste/${d.token}`;
  return {
    subject: `Wieder Tickets frei: ${d.event_title}`,
    html: `<div style="font-family:system-ui,sans-serif;max-width:560px;margin:auto;color:#141518">
      <h2>Gute Nachricht${d.name ? `, ${esc(d.name.split(" ")[0])}` : ""}!</h2>
      <p>Für <b>${esc(d.event_title)}</b> (${esc(dateTime(d.starts_at))}) sind wieder Tickets frei${d.category ? ` in der Kategorie ${esc(d.category)}` : ""}.
      Du stehst auf der Warteliste für ${d.quantity} Ticket${d.quantity === 1 ? "" : "s"}.</p>
      <p>Wir halten die Plätze <b>12 Stunden</b> für dich frei. Danach geht es mit der nächsten Person auf der Liste weiter.</p>
      <p><a href="${link}" style="display:inline-block;background:#141518;color:#fff;padding:12px 18px;border-radius:8px;text-decoration:none">Jetzt Tickets kaufen</a></p>
      <p style="color:#666;font-size:13px">Kein Interesse mehr? <a href="${off}" style="color:#666">Von der Warteliste abmelden</a>.</p>
      <p style="color:#666;font-size:13px">Bremer Tor Tickets</p></div>`,
  };
}

/** Freie Plätze an die Warteliste vergeben und E-Mails senden. Ohne eventId: alle Veranstaltungen. Gibt die Anzahl der Benachrichtigten zurück. */
export async function processWaitlist(eventId?: string | null) {
  const { data, error } = await adminDb().rpc("waitlist_process", { p_event_id: eventId ?? null });
  if (error) { console.error("[warteliste]", error.message); return 0; }
  const due = (data ?? []) as Due[];
  for (const d of due) {
    const m = waitlistMail(d);
    await sendMail(d.email, m.subject, m.html).catch((e) => console.error("[warteliste] Mail", e));
  }
  return due.length;
}

/** Hat die Veranstaltung Wartende? (günstige Vorprüfung, bevor processWaitlist läuft) */
export async function hasWaiting(eventId: string) {
  const { count } = await adminDb().from("waitlist").select("id", { count: "exact", head: true }).eq("event_id", eventId).eq("status", "waiting");
  return (count ?? 0) > 0;
}

export const WAIT_STATUS: Record<WaitlistEntry["status"], string> = { waiting: "wartet", notified: "informiert", bought: "hat gekauft", cancelled: "abgemeldet" };
