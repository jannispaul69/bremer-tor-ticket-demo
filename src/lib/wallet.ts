import "server-only";
import { createSign } from "node:crypto";
import { PKPass } from "passkit-generator";
import { adminDb } from "./supabase/admin";
import { siteUrl } from "./mode";
import { qrPayload } from "./qr";
import { APPLE_PASS_IMAGES } from "./wallet-assets";
import { placeText } from "./calendar";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { designAsset, ticketDesign, walletColors } from "./ticketDesigns";

/** Bildstreifen des Ticket-Designs (strip.png, @2x, @3x) aus public/designs/<key>/wallet/. */
async function designStrip(key: string | null | undefined) {
  const dir = path.join(process.cwd(), "public", "designs", ticketDesign(key).key, "wallet");
  const out: Record<string, Buffer> = {};
  for (const f of ["strip.png", "strip@2x.png", "strip@3x.png"]) {
    try { out[f] = await readFile(path.join(dir, f)); } catch { /* ohne Streifen geht es auch */ }
  }
  return out;
}

/**
 * Tickets für Apple Wallet (.pkpass) und Google Wallet („Speichern“-Link mit signiertem JWT).
 *
 * Apple (Apple Developer Program, 99 €/Jahr): Pass Type ID + Zertifikat anlegen, dann setzen:
 *   APPLE_WALLET_PASS_TYPE_ID  z. B. pass.de.bremertor.tickets
 *   APPLE_WALLET_TEAM_ID       10-stellige Team-ID
 *   APPLE_WALLET_CERT          Pass-Zertifikat (PEM, Base64-kodiert)
 *   APPLE_WALLET_KEY           privater Schlüssel (PEM, Base64-kodiert)
 *   APPLE_WALLET_KEY_PASSPHRASE (falls der Schlüssel ein Passwort hat)
 *   APPLE_WALLET_WWDR          Apple WWDR G4 Zwischenzertifikat (PEM, Base64-kodiert)
 * Google (kostenlos, Google Pay & Wallet Console + Google-Cloud-Dienstkonto):
 *   GOOGLE_WALLET_ISSUER_ID       Aussteller-ID aus der Wallet Console
 *   GOOGLE_WALLET_SERVICE_ACCOUNT JSON-Schlüssel des Dienstkontos (roh oder Base64)
 * Ohne diese Werte zeigt der Shop eine Vorschau des Wallet-Tickets (Testversion).
 */

const pem = (v: string | undefined) => {
  if (!v) return "";
  const t = v.trim();
  return t.startsWith("-----") ? t.replace(/\\n/g, "\n") : Buffer.from(t, "base64").toString("utf8");
};

export const appleReady = () =>
  !!(process.env.APPLE_WALLET_PASS_TYPE_ID && process.env.APPLE_WALLET_TEAM_ID && process.env.APPLE_WALLET_CERT && process.env.APPLE_WALLET_KEY && process.env.APPLE_WALLET_WWDR);

function googleAccount(): { client_email: string; private_key: string } | null {
  const raw = process.env.GOOGLE_WALLET_SERVICE_ACCOUNT?.trim();
  if (!raw || !process.env.GOOGLE_WALLET_ISSUER_ID) return null;
  try { return JSON.parse(raw.startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8")); } catch { return null; }
}
export const googleReady = () => !!googleAccount();

export type WalletTicket = {
  ticket_no: string; holder_name: string; status: string; category: string; price_cents: number; addon_names: string[];
  order_id: string; order_no: string; access_token: string;
  event: { id: string; title: string; slug: string; starts_at: string; doors_at: string | null; ends_at: string | null; venue: string | null; city: string | null; address?: string | null; ticket_design?: string | null };
  area: { name: string; accent: string; logo_url: string | null; legal_entity: string | null; address: string | null; contact_email: string | null };
};

/** Ticket laden, nur mit passendem Bestell-Link (Bestellnummer + geheimer Schlüssel). */
export async function loadWalletTicket(ticketNo: string, orderId: string | null, token: string | null): Promise<WalletTicket | null> {
  if (!orderId || !token || !/^[0-9a-f-]{36}$/.test(orderId) || !/^[A-Z0-9-]{4,40}$/.test(ticketNo)) return null;
  const { data } = await adminDb().from("tickets")
    .select("ticket_no, holder_name, status, price_cents, addon_names, events(id, title, slug, starts_at, doors_at, ends_at, venue, city, address, ticket_design), ticket_categories(name), orders!inner(id, order_no, access_token, status, areas(name, accent, logo_url, legal_entity, address, contact_email))")
    .eq("ticket_no", ticketNo).eq("orders.id", orderId).maybeSingle();
  const r = data as unknown as {
    ticket_no: string; holder_name: string; status: string; price_cents: number; addon_names: string[] | null;
    events: WalletTicket["event"]; ticket_categories: { name: string };
    orders: { id: string; order_no: string; access_token: string; status: string; areas: WalletTicket["area"] };
  } | null;
  if (!r || r.orders.access_token !== token || r.orders.status !== "paid") return null;
  return {
    ticket_no: r.ticket_no, holder_name: r.holder_name, status: r.status, category: r.ticket_categories.name, price_cents: r.price_cents,
    addon_names: r.addon_names ?? [], order_id: r.orders.id, order_no: r.orders.order_no, access_token: r.orders.access_token,
    event: r.events, area: r.orders.areas,
  };
}

const berlin = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(iso).toLocaleString("de-DE", { timeZone: "Europe/Berlin", ...o });
export const passDate = (iso: string) => berlin(iso, { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric" });
export const passTime = (iso: string) => berlin(iso, { hour: "2-digit", minute: "2-digit" });
const place = (t: WalletTicket) => placeText(t.event.venue, t.event.address || t.area.address, t.event.city);
const ticketUrl = (t: WalletTicket) => `${siteUrl()}/bestellung/${t.order_id}?t=${t.access_token}`;

// ---------------------------------------------------------------- Apple Wallet
export async function applePass(t: WalletTicket): Promise<Buffer> {
  const colors = walletColors(t.event.ticket_design);
  const passJson = {
    formatVersion: 1,
    passTypeIdentifier: process.env.APPLE_WALLET_PASS_TYPE_ID,
    teamIdentifier: process.env.APPLE_WALLET_TEAM_ID,
    organizationName: t.area.legal_entity ?? t.area.name,
    description: `Ticket ${t.event.title}`,
    serialNumber: t.ticket_no,
    foregroundColor: colors.foregroundColor,
    backgroundColor: colors.backgroundColor,
    labelColor: colors.labelColor,
    relevantDate: t.event.doors_at ?? t.event.starts_at,
    expirationDate: new Date(new Date(t.event.ends_at ?? t.event.starts_at).getTime() + 12 * 3600e3).toISOString(),
    voided: t.status !== "valid",
    sharingProhibited: true,
    barcodes: [{ format: "PKBarcodeFormatQR", message: qrPayload(t.ticket_no), messageEncoding: "iso-8859-1", altText: t.ticket_no }],
    eventTicket: {
      headerFields: [{ key: "date", label: "Datum", value: passDate(t.event.starts_at) }],
      primaryFields: [{ key: "event", label: t.area.name, value: t.event.title }],
      secondaryFields: [
        { key: "start", label: "Beginn", value: `${passTime(t.event.starts_at)} Uhr` },
        ...(t.event.doors_at ? [{ key: "doors", label: "Einlass", value: `${passTime(t.event.doors_at)} Uhr` }] : []),
        { key: "cat", label: "Kategorie", value: t.category, textAlignment: "PKTextAlignmentRight" },
      ],
      auxiliaryFields: [
        { key: "name", label: "Name", value: t.holder_name },
        { key: "no", label: "Ticket", value: t.ticket_no, textAlignment: "PKTextAlignmentRight" },
      ],
      backFields: [
        { key: "venue", label: "Ort", value: place(t) || "–" },
        ...(t.addon_names.length ? [{ key: "addons", label: "Inklusive", value: t.addon_names.join(", ") }] : []),
        { key: "order", label: "Bestellung", value: t.order_no },
        { key: "link", label: "Ticket online", value: ticketUrl(t), attributedValue: `<a href="${ticketUrl(t)}">Ticket im Browser öffnen</a>` },
        { key: "seller", label: "Veranstalter", value: [t.area.legal_entity ?? t.area.name, t.area.contact_email].filter(Boolean).join("\n") },
        { key: "hint", label: "Einlass", value: "QR-Code am Eingang vorzeigen. Das Ticket ist personalisiert und kann in „Mein Konto“ umgeschrieben werden." },
      ],
    },
  };
  const files: Record<string, Buffer> = { "pass.json": Buffer.from(JSON.stringify(passJson)) };
  for (const [name, b64] of Object.entries(APPLE_PASS_IMAGES)) files[name] = Buffer.from(b64, "base64");
  Object.assign(files, await designStrip(t.event.ticket_design));
  const pass = new PKPass(files, {
    wwdr: pem(process.env.APPLE_WALLET_WWDR),
    signerCert: pem(process.env.APPLE_WALLET_CERT),
    signerKey: pem(process.env.APPLE_WALLET_KEY),
    signerKeyPassphrase: process.env.APPLE_WALLET_KEY_PASSPHRASE || undefined,
  });
  return pass.getAsBuffer();
}

// ---------------------------------------------------------------- Google Wallet
const gid = (s: string) => s.replace(/[^A-Za-z0-9._-]/g, "_");
const loc = (value: string) => ({ defaultValue: { language: "de", value } });

export function googleObjects(t: WalletTicket, issuer: string) {
  const classId = `${issuer}.event_${gid(t.event.id)}`;
  const cls = {
    id: classId,
    issuerName: "Bremer Tor Tickets",
    reviewStatus: "UNDER_REVIEW",
    eventName: loc(t.event.title),
    venue: { name: loc(t.event.venue ?? t.area.name), address: loc(place(t) || t.area.name) },
    dateTime: { start: t.event.starts_at, ...(t.event.doors_at ? { doorsOpen: t.event.doors_at } : {}), ...(t.event.ends_at ? { end: t.event.ends_at } : {}) },
    logo: { sourceUri: { uri: `${siteUrl()}/wallet/logo-google.png` }, contentDescription: loc("Bremer Tor Tickets") },
    hexBackgroundColor: walletColors(t.event.ticket_design).hex,
    heroImage: { sourceUri: { uri: `${siteUrl()}${designAsset(t.event.ticket_design, "wallet/hero.png")}` }, contentDescription: loc(t.event.title) },
    homepageUri: { uri: `${siteUrl()}/veranstaltung/${t.event.slug}`, description: "Infos zur Veranstaltung" },
  };
  const obj = {
    id: `${issuer}.${gid(t.ticket_no)}`,
    classId,
    state: t.status === "valid" ? "ACTIVE" : "INACTIVE",
    ticketHolderName: t.holder_name,
    ticketNumber: t.ticket_no,
    ticketType: loc(t.category),
    barcode: { type: "QR_CODE", value: qrPayload(t.ticket_no), alternateText: t.ticket_no },
    hexBackgroundColor: walletColors(t.event.ticket_design).hex,
    linksModuleData: { uris: [{ uri: ticketUrl(t), description: "Ticket im Browser öffnen" }] },
    textModulesData: [
      { header: "Bestellung", body: t.order_no },
      ...(t.addon_names.length ? [{ header: "Inklusive", body: t.addon_names.join(", ") }] : []),
      { header: "Veranstalter", body: t.area.legal_entity ?? t.area.name },
    ],
  };
  return { cls, obj };
}

const b64u = (s: string | Buffer) => Buffer.from(s).toString("base64url");

/** „In Google Wallet speichern“-Link. Klasse und Ticket stecken signiert im Link, Google legt sie beim Speichern an. */
export function googleSaveUrl(t: WalletTicket) {
  const sa = googleAccount();
  if (!sa) return null;
  const { cls, obj } = googleObjects(t, process.env.GOOGLE_WALLET_ISSUER_ID!);
  const claims = {
    iss: sa.client_email, aud: "google", typ: "savetowallet", iat: Math.floor(Date.now() / 1000),
    origins: [siteUrl()], payload: { eventTicketClasses: [cls], eventTicketObjects: [obj] },
  };
  const unsigned = `${b64u(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${b64u(JSON.stringify(claims))}`;
  const sig = createSign("RSA-SHA256").update(unsigned).sign(sa.private_key.replace(/\\n/g, "\n"));
  return `https://pay.google.com/gp/v/save/${unsigned}.${b64u(sig)}`;
}

/** Links für die Buttons am Ticket (laufen über den Server, damit die Prüfung des Bestell-Links greift). */
export const walletHref = (kind: "apple" | "google", ticketNo: string, orderId: string, token: string) =>
  `/api/wallet/${kind}/${encodeURIComponent(ticketNo)}?o=${orderId}&t=${token}`;
