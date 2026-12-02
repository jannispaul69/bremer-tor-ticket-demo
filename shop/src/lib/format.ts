// Formatierung immer in deutscher Schreibweise und Zeitzone Europe/Berlin (auch wenn der Server in UTC läuft).
const TZ = "Europe/Berlin";

export const eur = (cents: number) =>
  (cents / 100).toLocaleString("de-DE", { style: "currency", currency: "EUR" });

export const eur0 = (cents: number) =>
  (cents / 100).toLocaleString("de-DE", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });

export const int = (n: number) => Math.round(n).toLocaleString("de-DE");

export const dateLong = (iso: string | Date) =>
  new Date(iso).toLocaleDateString("de-DE", { timeZone: TZ, weekday: "short", day: "2-digit", month: "2-digit", year: "numeric" });

export const time = (iso: string | Date) =>
  new Date(iso).toLocaleTimeString("de-DE", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });

export const dateTime = (iso: string | Date) => `${dateLong(iso)}, ${time(iso)} Uhr`;

export const dayNum = (iso: string | Date) => new Date(iso).toLocaleDateString("de-DE", { timeZone: TZ, day: "2-digit" });
export const monShort = (iso: string | Date) =>
  new Date(iso).toLocaleDateString("de-DE", { timeZone: TZ, month: "short" }).replace(".", "");

/** "2026-12-31T18:00" in Berliner Ortszeit für <input type="datetime-local"> */
export function toLocalInput(iso: string | null | undefined) {
  if (!iso) return "";
  const d = new Date(iso);
  const parts = new Intl.DateTimeFormat("sv-SE", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(d);
  return parts.replace(" ", "T");
}

/** Umkehrung: Eingabe in Berliner Ortszeit -> ISO mit korrektem Offset (Sommer-/Winterzeit) */
export function fromLocalInput(v: string | null | undefined): string | null {
  if (!v) return null;
  const [date, t] = v.split("T");
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = (t || "00:00").split(":").map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  // Offset der Zeitzone zu diesem Zeitpunkt bestimmen
  const asBerlin = new Date(new Date(guess).toLocaleString("en-US", { timeZone: TZ }));
  const asUtc = new Date(new Date(guess).toLocaleString("en-US", { timeZone: "UTC" }));
  const offset = asBerlin.getTime() - asUtc.getTime();
  return new Date(guess - offset).toISOString();
}

export const slugify = (s: string) =>
  s.toLowerCase()
    .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);

export const centsFromInput = (v: FormDataEntryValue | null) => {
  const n = Number(String(v ?? "").replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) ? Math.round(n * 100) : NaN;
};
