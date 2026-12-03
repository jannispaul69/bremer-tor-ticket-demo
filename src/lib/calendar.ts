// Kalender-Import: .ics-Datei (Apple Kalender, Outlook-Programm, Thunderbird, Android ...) und direkte Links
// für Google Kalender, Outlook.com, Microsoft 365 und Yahoo. Ohne "server-only": reine Funktionen.

export type CalEvent = {
  uid: string; title: string; starts_at: string; ends_at?: string | null; doors_at?: string | null;
  venue?: string | null; city?: string | null; address?: string | null; url: string; description?: string | null; organizer?: string | null;
  cancelled?: boolean;
};

const DEFAULT_HOURS = 4;
export const endOf = (e: Pick<CalEvent, "starts_at" | "ends_at">) =>
  e.ends_at ? new Date(e.ends_at) : new Date(new Date(e.starts_at).getTime() + DEFAULT_HOURS * 3600e3);

const utc = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, ""); // 20270626T170000Z
export const placeText = (venue?: string | null, address?: string | null, city?: string | null) => location({ venue, address, city } as CalEvent);
const location = (e: CalEvent) => {
  const parts = [e.venue, e.address].filter(Boolean) as string[];
  if (e.city && !parts.some((p) => p.includes(e.city!))) parts.push(e.city);
  return parts.filter((v, i, a) => a.indexOf(v) === i).join(", ");
};
const berlinTime = (iso: string) => new Date(iso).toLocaleTimeString("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" });
const details = (e: CalEvent) =>
  [e.doors_at ? `Einlass ${berlinTime(e.doors_at)} Uhr` : null, e.description?.slice(0, 600), `Tickets und Infos: ${e.url}`].filter(Boolean).join("\n\n");

// RFC 5545: Sonderzeichen maskieren, Zeilen nach 75 Bytes falten, CRLF
const icsText = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
function fold(line: string) {
  const out: string[] = [];
  let cur = "", bytes = 0;
  for (const ch of line) {
    const b = Buffer.byteLength(ch);
    if (bytes + b > 74) { out.push(cur); cur = " "; bytes = 1; }
    cur += ch; bytes += b;
  }
  out.push(cur);
  return out.join("\r\n");
}

export function ics(events: CalEvent[], opts: { name?: string; refreshHours?: number } = {}) {
  const now = utc(new Date());
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Bremer Tor Tickets//DE", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    ...(opts.name ? [`X-WR-CALNAME:${icsText(opts.name)}`, "X-WR-TIMEZONE:Europe/Berlin"] : []),
    ...(opts.refreshHours ? [`REFRESH-INTERVAL;VALUE=DURATION:PT${opts.refreshHours}H`, `X-PUBLISHED-TTL:PT${opts.refreshHours}H`] : []),
  ];
  for (const e of events) {
    lines.push(
      "BEGIN:VEVENT", `UID:${e.uid}`, `DTSTAMP:${now}`, `DTSTART:${utc(new Date(e.starts_at))}`, `DTEND:${utc(endOf(e))}`,
      `SUMMARY:${icsText((e.cancelled ? "ABGESAGT: " : "") + e.title)}`, `DESCRIPTION:${icsText(details(e))}`, `URL:${e.url}`,
      ...(location(e) ? [`LOCATION:${icsText(location(e))}`] : []),
      `STATUS:${e.cancelled ? "CANCELLED" : "CONFIRMED"}`,
      // Erinnerung im Kalender 3 Stunden vorher
      "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${icsText(e.title)}`, "TRIGGER:-PT3H", "END:VALARM",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}

export type CalLink = { key: string; label: string; href: string; hint?: string };

/** Links für alle gängigen Kalender. icsUrl = absolute Adresse der .ics-Datei dieses Termins. */
export function calendarLinks(e: CalEvent, icsUrl: string): CalLink[] {
  const start = new Date(e.starts_at), end = endOf(e);
  const q = (o: Record<string, string>) => new URLSearchParams(o).toString();
  const loc = location(e), desc = details(e);
  const ms = (base: string) => `${base}?${q({ path: "/calendar/action/compose", rru: "addevent", subject: e.title, startdt: start.toISOString(), enddt: end.toISOString(), body: desc, location: loc })}`;
  return [
    { key: "apple", label: "Apple Kalender", hint: "iPhone, iPad, Mac", href: icsUrl },
    { key: "google", label: "Google Kalender", hint: "Android, Gmail", href: `https://calendar.google.com/calendar/render?${q({ action: "TEMPLATE", text: e.title, dates: `${utc(start)}/${utc(end)}`, details: desc, location: loc, ctz: "Europe/Berlin" })}` },
    { key: "outlook", label: "Outlook.com", hint: "Hotmail, Live", href: ms("https://outlook.live.com/calendar/0/action/compose") },
    { key: "office", label: "Microsoft 365", hint: "Outlook Firma/Schule", href: ms("https://outlook.office.com/calendar/0/action/compose") },
    { key: "yahoo", label: "Yahoo Kalender", href: `https://calendar.yahoo.com/?${q({ v: "60", title: e.title, st: utc(start), et: utc(end), desc, in_loc: loc })}` },
    { key: "ics", label: "Andere (.ics-Datei)", hint: "Outlook-Programm, Thunderbird", href: `${icsUrl}${icsUrl.includes("?") ? "&" : "?"}download=1` },
  ];
}
