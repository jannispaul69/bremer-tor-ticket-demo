import "server-only";
import { eur, dateTime } from "./format";

/** Versand über Resend (https://resend.com). Ohne RESEND_API_KEY nur Ausgabe im Server-Log. */
export async function sendMail(to: string, subject: string, html: string) {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.info(`[mail:dry-run] an ${to}: ${subject}`);
    return { ok: true, dryRun: true };
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: process.env.MAIL_FROM || "Bremer Tor Tickets <tickets@example.com>", to, subject, html }),
  });
  if (!res.ok) console.error("[mail] Versand fehlgeschlagen", res.status, await res.text());
  return { ok: res.ok, dryRun: false };
}

const site = () => (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

export function orderConfirmationMail(o: {
  id: string; order_no: string; access_token: string; area_name: string; first_name: string | null; total_cents: number;
  tickets: { ticket_no: string; event: string; starts_at: string; category: string }[]; vouchers: { code: string; amount_cents: number }[];
}) {
  const link = `${site()}/bestellung/${o.id}?t=${o.access_token}`;
  const rows = o.tickets.map((t) => `<tr><td style="padding:6px 0">${esc(t.event)}<br><small style="color:#666">${esc(dateTime(t.starts_at))} · ${esc(t.category)}</small></td><td style="padding:6px 0;text-align:right;font-family:monospace">${t.ticket_no}</td></tr>`).join("");
  const vs = o.vouchers.map((v) => `<p>Gutschein über ${eur(v.amount_cents)}: <b style="font-family:monospace">${v.code}</b></p>`).join("");
  return {
    subject: `Deine Bestellung ${o.order_no} bei ${o.area_name}`,
    html: `<div style="font-family:system-ui,sans-serif;max-width:560px;margin:auto;color:#141518">
      <h2>Danke${o.first_name ? `, ${esc(o.first_name)}` : ""}!</h2>
      <p>Deine Bestellung <b>${o.order_no}</b> bei ${esc(o.area_name)} ist bezahlt (${eur(o.total_cents)}).</p>
      ${o.tickets.length ? `<table style="width:100%;border-collapse:collapse">${rows}</table>` : ""}
      ${vs}
      <p><a href="${link}" style="display:inline-block;background:#141518;color:#fff;padding:12px 18px;border-radius:8px;text-decoration:none">Tickets anzeigen & ausdrucken</a></p>
      <p style="color:#666;font-size:13px">Am Einlass einfach den QR-Code auf dem Handy oder ausgedruckt vorzeigen. Tickets kannst du in „Mein Konto“ auf andere Personen umschreiben.</p>
      <p style="color:#666;font-size:13px">Bremer Tor Tickets</p></div>`,
  };
}
