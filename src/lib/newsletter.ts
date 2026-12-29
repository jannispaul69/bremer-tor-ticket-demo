import "server-only";
import { adminDb } from "./supabase/admin";
import { siteUrl } from "./mode";
import { esc, mailButton, mailLayout, mailProvider, sendMail } from "./email";
import { dateLong, time } from "./format";
import { abs, mailBrand, type MailBrand } from "./mailBrand";
import { issueDrinks } from "./drinks";

/**
 * Newsletter mit Double-Opt-in: Anmeldung -> Bestätigungsmail -> erst nach Klick „confirmed“.
 * Segmente = Häuser: Empfänger wählen Häuser (leer = alle). Eine Aussendung für Haus X geht an alle,
 * die X gewählt haben oder alle Häuser. Abmelden per Link in jeder Mail (auch One-Click im Mailprogramm).
 */

export const confirmUrl = (token: string) => `${siteUrl()}/newsletter/bestaetigen?t=${token}`;
export const unsubscribeUrl = (token: string) => `${siteUrl()}/newsletter/abmelden?t=${token}`;
/** Für den Mail-Header List-Unsubscribe (One-Click per POST, RFC 8058). */
export const oneClickUrl = (token: string) => `${siteUrl()}/api/newsletter/abmelden?t=${token}`;

type Sub = { id: string; email: string; first_name: string | null; area_ids: string[]; status: string; token: string; requested_at: string };

export async function subscribe(input: { email: string; first_name?: string | null; area_ids: string[]; source: string }) {
  const db = adminDb();
  const email = input.email.trim().toLowerCase();
  const { data: existing } = await db.from("newsletter_subscribers").select("*").ilike("email", email).maybeSingle();
  const s = existing as Sub | null;
  const areas = [...new Set(input.area_ids)];
  let sub: Sub;
  if (s) {
    // Bereits bestätigt: Häuser zusammenführen (leer = alle bleibt alle), keine neue Bestätigung nötig
    const merged = s.status === "confirmed" ? (s.area_ids.length === 0 || areas.length === 0 ? [] : [...new Set([...s.area_ids, ...areas])]) : areas;
    const next = s.status === "confirmed" ? { area_ids: merged, first_name: s.first_name ?? input.first_name ?? null }
      : { area_ids: merged, first_name: input.first_name ?? s.first_name, status: "pending", requested_at: new Date().toISOString(), unsubscribed_at: null, source: input.source };
    const { data } = await db.from("newsletter_subscribers").update(next).eq("id", s.id).select("*").single();
    sub = data as Sub;
    if (s.status === "confirmed") {
      // Neues Haus dazu gewählt: Freigetränk auch dort
      await issueDrinks(sub).catch((e) => console.error("[newsletter] Freigetränk", (e as Error).message));
      return { status: "confirmed" as const };
    }
    // Schutz vor Mail-Bomben: höchstens eine Bestätigungsmail je 10 Minuten
    if (s.status === "pending" && Date.now() - new Date(s.requested_at).getTime() < 10 * 60e3) return { status: "pending" as const };
  } else {
    const { data, error } = await db.from("newsletter_subscribers")
      .insert({ email, first_name: input.first_name || null, area_ids: areas, source: input.source }).select("*").single();
    if (error) throw new Error(error.message);
    sub = data as Sub;
  }
  await sendOptinMail(sub, areas);
  return { status: "sent" as const };
}

async function areaNames(ids: string[]) {
  const { data } = await adminDb().from("areas").select("id, name").eq("active", true).order("sort");
  const all = (data ?? []) as { id: string; name: string }[];
  return ids.length ? all.filter((a) => ids.includes(a.id)).map((a) => a.name) : all.map((a) => a.name);
}

async function sendOptinMail(sub: Sub, areas: string[]) {
  const names = await areaNames(areas);
  const brand = await mailBrand(areas.length === 1 ? areas[0] : null);
  const html = mailLayout(`
    <h2 style="margin:0 0 8px">Fast geschafft${sub.first_name ? `, ${esc(sub.first_name)}` : ""}!</h2>
    <p>Bitte bestätige, dass du den Newsletter von Bremer Tor Tickets bekommen möchtest. Du erhältst Infos zu neuen Veranstaltungen, Vorverkaufsstarts und Aktionen für: <b>${names.map(esc).join(", ")}</b>.</p>
    <p style="margin:20px 0">${mailButton(confirmUrl(sub.token), "Anmeldung bestätigen")}</p>
    <p style="font-size:14px">Als Dankeschön bekommst du nach der Bestätigung ein <b>Freigetränk</b>${areas.length === 1 ? ` im ${esc(names[0] ?? "")}` : ""}.</p>
    <p style="color:#666;font-size:13px">Du hast dich nicht angemeldet? Dann ignoriere diese Mail einfach, ohne Bestätigung bekommst du nichts. Abmelden kannst du dich jederzeit über den Link in jeder Mail.</p>`,
    { preheader: "Bitte bestätige deine Anmeldung zum Newsletter.", brand });
  return sendMail(sub.email, "Bitte bestätige deine Newsletter-Anmeldung", html, { kind: "optin", refId: sub.id });
}

export async function confirm(token: string) {
  if (!/^[0-9a-f]{32}$/.test(token)) return null;
  const db = adminDb();
  const { data } = await db.from("newsletter_subscribers").select("*").eq("token", token).maybeSingle();
  const s = data as Sub | null;
  if (!s) return null;
  if (s.status !== "confirmed") {
    await db.from("newsletter_subscribers").update({ status: "confirmed", confirmed_at: new Date().toISOString(), unsubscribed_at: null }).eq("id", s.id);
    // Kundenkonto (falls vorhanden) mitziehen, damit die Kundenliste die Einwilligung zeigt
    await db.from("customers").update({ marketing_optin: true, optin_at: new Date().toISOString() }).ilike("email", s.email);
  }
  // Freigetränk(e) anlegen (nur fehlende, Mail nur für neue) und alle des Abonnenten zeigen
  await issueDrinks(s).catch((e) => console.error("[newsletter] Freigetränk", (e as Error).message));
  const { data: drinks } = await db.from("drink_vouchers").select("token, valid_until, redeemed_at, areas(name)").eq("subscriber_id", s.id);
  return { ...s, names: await areaNames(s.area_ids), drinks: ((drinks ?? []) as unknown as { token: string; valid_until: string; redeemed_at: string | null; areas: { name: string } }[]) };
}

export async function unsubscribe(token: string) {
  if (!/^[0-9a-f]{32}$/.test(token)) return null;
  const db = adminDb();
  const { data } = await db.from("newsletter_subscribers").select("id, email, status").eq("token", token).maybeSingle();
  if (!data) return null;
  if (data.status !== "unsubscribed") {
    await db.from("newsletter_subscribers").update({ status: "unsubscribed", unsubscribed_at: new Date().toISOString() }).eq("id", data.id);
    await db.from("customers").update({ marketing_optin: false, optin_at: null }).ilike("email", data.email);
  }
  return data as { id: string; email: string };
}

// ---------------------------------------------------------------- Aussendungen
export type NlEvent = { slug: string; title: string; subtitle: string | null; starts_at: string; image_url: string | null; venue: string | null; area_name: string };

export function campaignHtml(c: { subject: string; body: string; events: NlEvent[]; first_name?: string | null; token: string; accent?: string; brand?: MailBrand }) {
  const paras = c.body.trim().split(/\n{2,}/).map((p) => `<p style="margin:0 0 12px">${esc(p).replace(/\n/g, "<br>").replace(/\{vorname\}/gi, esc(c.first_name ?? "")).replace(/ ,/g, ",")}</p>`).join("");
  const cards = c.events.map((e) => {
    const url = `${siteUrl()}/veranstaltung/${e.slug}?utm_source=newsletter&utm_medium=email&utm_campaign=${encodeURIComponent(c.subject.slice(0, 40))}`;
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 14px;border:1px solid #e4e4e7;border-radius:12px;overflow:hidden">
      ${e.image_url ? `<tr><td><a href="${url}"><img src="${esc(abs(e.image_url)!)}" alt="" width="512" style="display:block;width:100%;height:auto;max-height:240px;object-fit:cover"></a></td></tr>` : ""}
      <tr><td style="padding:14px 16px">
        <div style="font-size:12px;color:#6b6e75;text-transform:uppercase;letter-spacing:.06em;border-left:3px solid ${c.brand?.accent ?? c.accent ?? "#141518"};padding-left:8px">${esc(e.area_name)} · ${esc(dateLong(e.starts_at))}, ${time(e.starts_at)} Uhr</div>
        <div style="font-size:18px;font-weight:700;margin:4px 0">${esc(e.title)}</div>
        ${e.subtitle ? `<div style="color:#444;font-size:14px;margin-bottom:10px">${esc(e.subtitle)}</div>` : ""}
        ${mailButton(url, "Tickets sichern")}
      </td></tr></table>`;
  }).join("");
  return mailLayout(`<h2 style="margin:0 0 12px">${esc(c.subject)}</h2>${paras}${cards}`, {
    preheader: c.body.slice(0, 110), accent: c.accent, brand: c.brand,
    footer: `Du bekommst diese Mail, weil du den Newsletter von Bremer Tor Tickets bestellt hast. <a href="${unsubscribeUrl(c.token)}" style="color:#6b6e75">Abmelden</a>`,
  });
}

export async function loadNlEvents(ids: string[]): Promise<NlEvent[]> {
  if (!ids.length) return [];
  const { data } = await adminDb().from("events").select("id, slug, title, subtitle, starts_at, image_url, venue, areas(name)").in("id", ids).order("starts_at");
  return ((data ?? []) as unknown as (NlEvent & { areas: { name: string } })[]).map((e) => ({ ...e, area_name: e.areas.name }));
}

/** Alle Zeilen holen (Supabase liefert höchstens 1.000 je Abfrage). */
async function allRows<T>(page: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await page(from, from + 999);
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as T[];
    out.push(...rows);
    if (rows.length < 1000) return out;
  }
}

/**
 * Wie viele Newsletter-Mails jetzt raus dürfen. Eigene Postfächer (Strato) haben ein Stundenlimit:
 * MAIL_PER_HOUR (Standard 100). Newsletter nutzen höchstens 60 % davon, der Rest bleibt für Tickets und Login.
 */
async function newsletterBudget() {
  if (mailProvider() !== "smtp") return Infinity;
  const perHour = Number(process.env.MAIL_PER_HOUR) || 100;
  const since = new Date(Date.now() - 36e5).toISOString();
  const count = async (newsletterOnly: boolean) => {
    let q = adminDb().from("mail_log").select("id", { count: "exact", head: true }).eq("dry_run", false).gte("created_at", since);
    if (newsletterOnly) q = q.eq("kind", "newsletter");
    const { count: n, error } = await q;
    if (error) throw new Error(error.message);
    return n ?? 0;
  };
  const [all, nl] = await Promise.all([count(false), count(true)]);
  return Math.max(0, Math.min(Math.floor(perHour * 0.6) - nl, Math.floor(perHour * 0.8) - all));
}

/**
 * Eine Aussendung fortsetzen: schickt an alle bestätigten Empfänger des Segments, die sie laut Versandprotokoll
 * noch nicht haben, so weit Stundenlimit und Laufzeit reichen. Fertig = status "sent".
 */
export async function sendCampaign(id: string, maxMs = 240_000) {
  const db = adminDb();
  const until = Date.now() + maxMs;
  const { data: c } = await db.from("newsletter_campaigns").select("id, area_id, subject, body, event_ids, created_at").eq("id", id).eq("status", "sending").maybeSingle();
  if (!c) return { sent: 0, open: 0 };
  const [recipients, log, events, brand, budget] = await Promise.all([
    allRows<{ id: string; email: string; first_name: string | null; token: string }>((a, b) => db.rpc("newsletter_recipients", { p_area: c.area_id }).range(a, b)),
    allRows<{ to_email: string; ok: boolean }>((a, b) => db.from("mail_log").select("to_email, ok").eq("kind", "newsletter").eq("ref_id", id).order("created_at").order("id").range(a, b)),
    loadNlEvents(c.event_ids), mailBrand(c.area_id), newsletterBudget(),
  ]);
  const done = new Set(log.map((l) => l.to_email.toLowerCase()));
  const open = recipients.filter((r) => !done.has(r.email.toLowerCase()));
  const list = open.slice(0, budget);
  const step = mailProvider() === "smtp" ? 1 : 8; // eigenes Postfach: nacheinander
  let sent = 0, handled = 0, stop = false;
  for (let i = 0; i < list.length && !stop && Date.now() < until; i += step) {
    const res = await Promise.all(list.slice(i, i + step).map((r) => sendMail(r.email, c.subject, campaignHtml({ ...c, events, brand, first_name: r.first_name, token: r.token }), {
      kind: "newsletter", areaId: c.area_id, refId: c.id, unsubscribeUrl: oneClickUrl(r.token),
    })));
    sent += res.filter((x) => x.ok).length;
    handled += res.filter((x) => !x.temporary).length;
    if (res.some((x) => x.temporary)) stop = true; // Limit oder Störung: nächster Lauf macht weiter
    if (res.some((x) => !x.temporary && !x.logged)) {
      // Ohne Protokoll gäbe es Doppelversand: Aussendung anhalten
      await db.from("newsletter_campaigns").update({ status: "draft" }).eq("id", id);
      throw new Error("Versandprotokoll nicht schreibbar, Newsletter angehalten");
    }
  }
  const total = log.filter((l) => l.ok).length + sent;
  const left = open.length - handled;
  // Nach 7 Tagen aufgeben, damit nichts Veraltetes nachkommt
  const finished = left <= 0 || Date.now() - new Date(c.created_at).getTime() > 7 * 864e5;
  await db.from("newsletter_campaigns").update({ recipients: total, ...(finished ? { status: "sent", sent_at: new Date().toISOString() } : {}) }).eq("id", id);
  return { sent: total, open: finished ? 0 : left };
}

/** Alle laufenden Aussendungen fortsetzen (Cron). */
export async function continueCampaigns(maxMs: number) {
  const until = Date.now() + maxMs;
  const { data } = await adminDb().from("newsletter_campaigns").select("id").eq("status", "sending").order("created_at");
  let open = 0;
  for (const c of data ?? []) {
    if (Date.now() >= until) break;
    try { open += (await sendCampaign(c.id, until - Date.now())).open; } catch (e) { console.error("[newsletter]", c.id, (e as Error).message); }
  }
  return { open };
}
