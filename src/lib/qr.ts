import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { checkDigitOk } from "./ticketno.ts";
import { isDemo } from "./mode";

// Inhalt des QR-Codes: "BTT1.<Ticketnummer>.<Signatur>"
// Die Signatur verhindert, dass jemand sich gültige Ticketnummern ausdenkt.
// Der Einlass prüft zusätzlich online gegen die Datenbank (Entwertung, Storno).
const PREFIX = "BTT1";

function secret() {
  // Testmodus: fester Schlüssel, die Beispieltickets sind ohnehin nicht echt.
  const s = process.env.TICKET_SIGNING_SECRET || (isDemo() ? "testmodus-nur-beispieldaten-nicht-produktiv-0000" : "");
  if (!s || s.length < 32) throw new Error("TICKET_SIGNING_SECRET fehlt oder ist zu kurz (mind. 32 Zeichen).");
  return s;
}

function sign(ticketNo: string) {
  return createHmac("sha256", secret()).update(ticketNo).digest("base64url").slice(0, 16);
}

export function qrPayload(ticketNo: string) {
  return `${PREFIX}.${ticketNo}.${sign(ticketNo)}`;
}

/** Liefert die Ticketnummer, wenn der Code echt ist, sonst null. Manuelle Eingabe der Nummer ist erlaubt (ohne Signatur). */
export function parseQr(raw: string): { ticketNo: string; signed: boolean } | null {
  const s = raw.trim();
  const m = s.match(/^BTT1\.([A-Z0-9-]{8,30})\.([A-Za-z0-9_-]{16})$/);
  if (m) {
    const a = Buffer.from(sign(m[1])), b = Buffer.from(m[2]);
    return a.length === b.length && timingSafeEqual(a, b) ? { ticketNo: m[1], signed: true } : null;
  }
  const manual = s.toUpperCase().replace(/\s+/g, "");
  if (/^[A-Z0-9]{2,4}-\d{4}-\d{5}-\d$/.test(manual) && checkDigitOk(manual)) return { ticketNo: manual, signed: false };
  return null;
}

