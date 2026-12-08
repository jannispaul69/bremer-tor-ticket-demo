import { toLocalInput } from "./format";

/**
 * Termine einer Veranstaltungsreihe berechnen (Ortszeit Bremen, Uhrzeit bleibt auch über die Zeitumstellung gleich).
 * mode: weekly (jede Woche), biweekly (alle 2 Wochen), monthly_nth (z. B. jeden 1. Sonntag), monthly_day (z. B. jeden 15.), dates (Liste).
 */
export type SeriesMode = "weekly" | "biweekly" | "monthly_nth" | "monthly_day" | "dates";
export const SERIES_MODES: Record<SeriesMode, string> = {
  weekly: "jede Woche", biweekly: "alle 2 Wochen", monthly_nth: "jeden Monat am gleichen Wochentag (z. B. 1. Sonntag)",
  monthly_day: "jeden Monat am gleichen Tag (z. B. am 15.)", dates: "an einzelnen Daten",
};
const WD = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
export const MAX_SERIES = 60;

const ymd = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
const parse = (s: string) => { const [y, m, d] = s.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)); };

/** Liest „24.12.2026“, „24.12.26“ oder „2026-12-24“. */
export function parseDate(s: string): string | null {
  const t = s.trim();
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = t.match(/^(\d{1,2})\.(\d{1,2})\.(\d{2}|\d{4})$/);
  if (m) { const y = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]); return `${y}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`; }
  return null;
}

/** Neue Termine (Datum yyyy-mm-dd, ohne den Ausgangstermin), aufsteigend, höchstens MAX_SERIES. */
export function seriesDates(baseIso: string, mode: SeriesMode, until: string | null, list: string[] = []): string[] {
  const base = toLocalInput(baseIso).slice(0, 10);
  const start = parse(base);
  if (mode === "dates") return [...new Set(list.map(parseDate).filter((d): d is string => !!d && d > base))].sort().slice(0, MAX_SERIES);
  if (!until) return [];
  const end = parse(until);
  const out: string[] = [];
  if (mode === "weekly" || mode === "biweekly") {
    const step = mode === "weekly" ? 7 : 14;
    for (let d = new Date(start.getTime() + step * 864e5); d <= end && out.length < MAX_SERIES; d = new Date(d.getTime() + step * 864e5)) out.push(ymd(d));
  } else if (mode === "monthly_day") {
    const day = start.getUTCDate();
    for (let i = 1; out.length < MAX_SERIES; i++) {
      const d = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + i, day));
      if (d > end) break;
      if (d.getUTCDate() === day) out.push(ymd(d)); // 31. gibt es nicht in jedem Monat
    }
  } else {
    const wd = start.getUTCDay(), nth = Math.ceil(start.getUTCDate() / 7);
    for (let i = 1; out.length < MAX_SERIES; i++) {
      const first = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + i, 1));
      if (first > end) break;
      const d = new Date(first.getTime() + (((wd - first.getUTCDay() + 7) % 7) + (nth - 1) * 7) * 864e5);
      if (d.getUTCMonth() === first.getUTCMonth() && d <= end) out.push(ymd(d)); // 5. Sonntag gibt es nicht immer
    }
  }
  return out;
}

export function seriesLabel(baseIso: string, mode: SeriesMode) {
  const d = parse(toLocalInput(baseIso).slice(0, 10));
  if (mode === "weekly") return `jeden ${WD[d.getUTCDay()]}`;
  if (mode === "biweekly") return `jeden 2. ${WD[d.getUTCDay()]}`;
  if (mode === "monthly_day") return `jeden Monat am ${d.getUTCDate()}.`;
  if (mode === "monthly_nth") return `jeden ${Math.ceil(d.getUTCDate() / 7)}. ${WD[d.getUTCDay()]} im Monat`;
  return "mehrere Termine";
}
