import { siteUrl } from "@/lib/mode";
import "server-only";
import { BTT_LOGO_PNG } from "./areaLogos";
import { adminDb } from "./supabase/admin";
import nodemailer, { type Transporter } from "nodemailer";
import { eur, dateTime } from "./format";
import { walletNamesHtml } from "./wallet-ready";

/**
 * E-Mail-Versand. Anbieter nach gesetztem Schlüssel (der erste gewinnt):
 *  SMTP_PASS (eigenes Postfach, Standard Strato: smtp.strato.de, Port 465; SMTP_USER = Absenderadresse),
 *  BREVO_API_KEY (Brevo, Server in der EU), POSTMARK_TOKEN (Postmark), RESEND_API_KEY (Resend).
 * Ohne Schlüssel: kein Versand, nur Eintrag im Versandprotokoll (Verwaltung > Newsletter & Mails) mit Vorschau.
 * Absender: MAIL_FROM, z. B. "Bremer Tor Tickets <tickets@bremer-tor-tickets.de>" (Domain beim Anbieter bestätigen: SPF, DKIM, DMARC).
 */
export type MailKind = "order" | "reminder" | "newsletter" | "optin" | "other";
export type MailOpts = { kind?: MailKind; areaId?: string | null; refId?: string | null; unsubscribeUrl?: string; replyTo?: string | null };

export const mailProvider = () =>
  process.env.SMTP_PASS ? "smtp" : process.env.BREVO_API_KEY ? "brevo" : process.env.POSTMARK_TOKEN ? "postmark" : process.env.RESEND_API_KEY ? "resend" : null;

function sender() {
  const raw = process.env.MAIL_FROM || "Bremer Tor Tickets <tickets@example.com>";
  const m = raw.match(/^\s*(.*?)\s*<([^>]+)>\s*$/);
  return m ? { name: m[1] || "Bremer Tor Tickets", email: m[2] } : { name: "Bremer Tor Tickets", email: raw.trim() };
}

// Eigenes Postfach (SMTP), eine Verbindung je Mail.
let smtp: Transporter | null = null;
function smtpTransport() {
  const port = Number(process.env.SMTP_PORT || 465);
  smtp ??= nodemailer.createTransport({
    host: process.env.SMTP_HOST || "smtp.strato.de", port, secure: port === 465, requireTLS: port !== 465,
    auth: { user: process.env.SMTP_USER || sender().email, pass: process.env.SMTP_PASS },
    connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000,
  });
  return smtp;
}

/** Textfassung für Mailprogramme ohne HTML (hilft auch gegen Spam-Einstufung). */
export const htmlToText = (html: string) => html
  .replace(/<head[\s\S]*?<\/head>/i, "").replace(/<div style="display:none[^>]*>[\s\S]*?<\/div>/gi, "")
  .replace(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, (_, h: string, t: string) => { const l = t.replace(/<[^>]+>/g, "").trim(); return l ? `${l} (${h})` : ""; })
  .replace(/<br\s*\/?>|<\/(p|div|tr|h[1-6]|li|table)>/gi, "\n").replace(/<\/td>/gi, " ").replace(/<[^>]+>/g, "")
  .replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&")
  .replace(/[ \t]+/g, " ").replace(/ ?\n ?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();

export async function sendMail(to: string, subject: string, html: string, opts: MailOpts = {}) {
  const provider = mailProvider();
  const from = sender();
  const bulk = opts.kind === "newsletter";
  const headers: Record<string, string> = {};
  if (opts.unsubscribeUrl) {
    headers["List-Unsubscribe"] = `<${opts.unsubscribeUrl}>`;
    headers["List-Unsubscribe-Post"] = "List-Unsubscribe=One-Click";
  }
  let ok = true;
  let temporary = false; // Versandlimit erreicht oder Server nicht erreichbar: später erneut versuchen
  try {
    if (provider === "smtp") {
      try {
        await smtpTransport().sendMail({ from: { name: from.name, address: from.email }, to, subject, html, text: htmlToText(html), headers, replyTo: opts.replyTo ?? undefined });
      } catch (e) {
        const err = e as Error & { responseCode?: number; code?: string };
        ok = false;
        // Nur eine endgültige Ablehnung der Empfängeradresse (5xx) gilt dem Empfänger, alles andere dem Versandweg
        temporary = !(err.code === "EENVELOPE" && (err.responseCode ?? 0) >= 500);
        console.error("[mail] SMTP", err.code, err.responseCode, err.message);
      }
    } else if (provider === "brevo") {
      const res = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: { "api-key": process.env.BREVO_API_KEY!, "Content-Type": "application/json", accept: "application/json" },
        body: JSON.stringify({ sender: from, to: [{ email: to }], subject, htmlContent: html, headers: Object.keys(headers).length ? headers : undefined, replyTo: opts.replyTo ? { email: opts.replyTo } : undefined }),
      });
      ok = res.ok; if (!ok) console.error("[mail] Brevo", res.status, await res.text());
    } else if (provider === "postmark") {
      const res = await fetch("https://api.postmarkapp.com/email", {
        method: "POST",
        headers: { "X-Postmark-Server-Token": process.env.POSTMARK_TOKEN!, "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          From: `${from.name} <${from.email}>`, To: to, Subject: subject, HtmlBody: html, ReplyTo: opts.replyTo ?? undefined,
          MessageStream: bulk ? process.env.POSTMARK_BROADCAST_STREAM || "broadcast" : "outbound",
          Headers: Object.entries(headers).map(([Name, Value]) => ({ Name, Value })),
        }),
      });
      ok = res.ok; if (!ok) console.error("[mail] Postmark", res.status, await res.text());
    } else if (provider === "resend") {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: `${from.name} <${from.email}>`, to, subject, html, headers, reply_to: opts.replyTo ?? undefined }),
      });
      ok = res.ok; if (!ok) console.error("[mail] Resend", res.status, await res.text());
    } else {
      console.info(`[mail:dry-run] an ${to}: ${subject}`);
    }
  } catch (e) {
    ok = false;
    console.error("[mail] Versand fehlgeschlagen", (e as Error).message);
  }
  // Newsletter, der nur am Versandweg scheiterte: nicht protokollieren, der nächste Lauf versucht es wieder
  if (temporary && opts.kind === "newsletter" && opts.refId) return { ok, dryRun: false, temporary, logged: false };
  const logged = await adminDb().from("mail_log").insert({
    kind: opts.kind ?? "other", area_id: opts.areaId ?? null, to_email: to, subject, ref_id: opts.refId ?? null,
    ok, dry_run: !provider, html: provider ? null : html,
  }).then((r) => !r.error, () => false);
  return { ok, dryRun: !provider, temporary, logged };
}

const site = siteUrl;
export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

/** Absender-Design (siehe mailBrand.ts). Ohne Brand: schlichter BTT-Kopf. */
export type MailBrandLike = {
  name: string; accent: string; logo: string | null; hero: string | null; address: string | null;
  houses?: { name: string; logo: string; url: string }[]; links: { label: string; href: string }[];
};

function brandHead(b: MailBrandLike | undefined, accent: string | undefined) {
  if (!b) return `<tr><td style="background:#141518;color:#fff;padding:16px 24px;font-weight:700;letter-spacing:.02em;border-bottom:3px solid ${accent ?? "#3a3c42"}"><img src="${site()}${BTT_LOGO_PNG}" alt="Bremer Tor Tickets" height="52" style="display:block;height:52px;width:auto;border:0"></td></tr>`;
  const logo = b.logo
    ? `<img src="${esc(b.logo)}" alt="${esc(b.name)}" height="52" style="display:block;margin:0 auto;height:52px;width:auto;max-width:260px;border:0">`
    : `<div style="font-size:20px;font-weight:800;letter-spacing:.04em;color:#fff;text-align:center">${esc(b.name.toUpperCase())}</div>`;
  const houses = b.houses?.length
    ? `<tr><td style="background:#101014;padding:0 16px 18px" align="center"><table role="presentation" cellpadding="0" cellspacing="0"><tr>${b.houses.map((h) =>
        `<td style="padding:0 8px"><a href="${esc(h.url)}"><img src="${esc(h.logo)}" alt="${esc(h.name)}" height="26" style="display:block;height:26px;width:auto;max-width:110px;border:0"></a></td>`).join("")}</tr></table></td></tr>`
    : "";
  const hero = b.hero ? `<tr><td><img src="${esc(b.hero)}" alt="" width="560" style="display:block;width:100%;height:auto;max-height:220px;object-fit:cover;border:0"></td></tr>` : "";
  return `<tr><td style="background:#101014;padding:24px 24px ${b.houses?.length ? "14px" : "22px"}" align="center">${logo}</td></tr>${houses}
<tr><td style="background:${b.accent};height:4px;line-height:4px;font-size:0">&nbsp;</td></tr>${hero}`;
}

function brandFoot(b: MailBrandLike | undefined) {
  if (!b) return "";
  const links = b.links.map((l) => `<a href="${esc(l.href)}" style="color:#e9e9ec;text-decoration:none;margin:0 8px;font-size:13px">${esc(l.label)}</a>`).join("·");
  return `<tr><td style="background:#101014;color:#a0a3ab;padding:18px 24px;text-align:center;font-size:13px;line-height:1.6">
<b style="color:#fff">${esc(b.name)}</b>${b.address ? `<br>${esc(b.address)}` : ""}<br>${links}</td></tr>`;
}

/** Gemeinsamer Rahmen aller Mails: schwarz/anthrazit, funktioniert in allen Mailprogrammen (Tabellen, Inline-Styles). Mit `brand` im Design des Hauses. */
export function mailLayout(inner: string, opts: { preheader?: string; footer?: string; accent?: string; brand?: MailBrandLike } = {}) {
  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>
<body style="margin:0;background:#f2f2f3;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#141518">
${opts.preheader ? `<div style="display:none;max-height:0;overflow:hidden">${esc(opts.preheader)}</div>` : ""}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f2f2f3"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:14px;overflow:hidden">
${brandHead(opts.brand, opts.accent)}
<tr><td style="padding:24px;line-height:1.5;font-size:15px">${inner}</td></tr>
${brandFoot(opts.brand)}
<tr><td style="padding:16px 24px;background:#f7f7f8;color:#6b6e75;font-size:12px;line-height:1.5">${opts.footer ?? ""}${opts.footer ? "<br>" : ""}Bremer Tor Gefken GmbH · Luxemburger Weg 2a · 28816 Stuhr · <a href="${site()}/impressum" style="color:#6b6e75">Impressum</a> · <a href="${site()}/datenschutz" style="color:#6b6e75">Datenschutz</a></td></tr>
</table></td></tr></table></body></html>`;
}

export const mailButton = (href: string, label: string, dark = true) =>
  `<a href="${href}" style="display:inline-block;background:${dark ? "#141518" : "#ffffff"};color:${dark ? "#ffffff" : "#141518"};border:1px solid #141518;padding:11px 16px;border-radius:9px;text-decoration:none;font-weight:600;font-size:14px;margin:0 6px 8px 0">${label}</a>`;

export function orderConfirmationMail(o: {
  /** Pflichtangaben und Widerrufsbelehrung (legalText.ts) */ legal?: string;
  id: string; order_no: string; access_token: string; area_name: string; first_name: string | null; total_cents: number;
  tickets: { ticket_no: string; event: string; event_slug: string; starts_at: string; category: string }[]; vouchers: { code: string; amount_cents: number }[];
}) {
  const link = `${site()}/bestellung/${o.id}?t=${o.access_token}`;
  const rows = o.tickets.map((t) => `<tr><td style="padding:6px 0">${esc(t.event)}<br><small style="color:#666">${esc(dateTime(t.starts_at))} · ${esc(t.category)}</small></td><td style="padding:6px 0;text-align:right;font-family:monospace">${t.ticket_no}</td></tr>`).join("");
  const vs = o.vouchers.map((v) => `<p>Gutschein über ${eur(v.amount_cents)}: <b style="font-family:monospace">${v.code}</b></p>`).join("");
  const events = [...new Map(o.tickets.map((t) => [t.event_slug, t])).values()];
  const cal = events.map((t) => `<a href="${site()}/api/kalender/${t.event_slug}" style="color:#141518">${esc(t.event)} in den Kalender</a>`).join("<br>");
  const wallet = walletNamesHtml();
  return {
    subject: `Deine Bestellung ${o.order_no} bei ${o.area_name}`,
    html: mailLayout(`
      <h2 style="margin:0 0 8px">Danke${o.first_name ? `, ${esc(o.first_name)}` : ""}!</h2>
      <p>Deine Bestellung <b>${o.order_no}</b> bei ${esc(o.area_name)} ist bezahlt (${eur(o.total_cents)}).</p>
      ${o.tickets.length ? `<table style="width:100%;border-collapse:collapse">${rows}</table>` : ""}
      ${vs}
      <p style="margin-top:18px">${mailButton(link, o.tickets.length ? "Tickets anzeigen" : "Bestellung anzeigen")}</p>
      ${o.tickets.length ? `${wallet ? `<p style="color:#444;font-size:14px">Auf der Ticketseite kannst du jedes Ticket in ${wallet} speichern.</p>` : ""}<p style="font-size:14px">${cal}</p>` : ""}
      <p style="color:#666;font-size:13px">Am Einlass einfach den QR-Code auf dem Handy oder ausgedruckt vorzeigen. Tickets kannst du in „Mein Konto“ auf andere Personen umschreiben.</p>${o.legal ?? ""}`,
      { preheader: `Bestellung ${o.order_no}: deine Tickets sind da.` }),
  };
}
