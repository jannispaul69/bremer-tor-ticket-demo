import { CalendarPlus, ChevronDown } from "lucide-react";
import { calendarLinks, type CalEvent } from "@/lib/calendar";

/** Termin in den Kalender: Apple, Google, Outlook.com, Microsoft 365, Yahoo, .ics. Ohne JavaScript (details/summary). */
export function AddToCalendar({ event, icsUrl, label = "In den Kalender", small }: { event: CalEvent; icsUrl: string; label?: string; small?: boolean }) {
  const links = calendarLinks(event, icsUrl);
  return (
    <details className="calpick noprint">
      <summary className={`btn ${small ? "sm" : ""}`}><CalendarPlus size={small ? 14 : 16} />{label}<ChevronDown size={14} className="calpick-chev" /></summary>
      <div className="calpick-menu">
        {links.map((l) => (
          <a key={l.key} href={l.href} target={l.key === "apple" || l.key === "ics" ? undefined : "_blank"} rel="noopener nofollow">
            <b>{l.label}</b>{l.hint && <small>{l.hint}</small>}
          </a>
        ))}
      </div>
    </details>
  );
}

/** Kalender-Abo: alle Termine eines Hauses landen automatisch im Kalender und bleiben aktuell. */
export function CalendarSubscribe({ feedUrl, name, label = "Termine abonnieren", small }: { feedUrl: string; name: string; label?: string; small?: boolean }) {
  const webcal = feedUrl.replace(/^https?:/, "webcal:");
  const enc = encodeURIComponent;
  const links = [
    { key: "apple", label: "Apple Kalender", hint: "iPhone, iPad, Mac", href: webcal },
    { key: "google", label: "Google Kalender", hint: "Android, Gmail", href: `https://calendar.google.com/calendar/r?cid=${enc(webcal)}` },
    { key: "outlook", label: "Outlook.com", href: `https://outlook.live.com/calendar/0/addfromweb?url=${enc(feedUrl)}&name=${enc(name)}` },
    { key: "office", label: "Microsoft 365", href: `https://outlook.office.com/calendar/0/addfromweb?url=${enc(feedUrl)}&name=${enc(name)}` },
    { key: "ics", label: "Adresse kopieren", hint: "für andere Kalender-Apps", href: feedUrl },
  ];
  return (
    <details className="calpick noprint">
      <summary className={`btn ${small ? "sm" : ""}`}><CalendarPlus size={small ? 14 : 16} />{label}<ChevronDown size={14} className="calpick-chev" /></summary>
      <div className="calpick-menu">
        <p className="dim" style={{ fontSize: ".8rem", padding: "4px 10px 6px" }}>Neue Termine erscheinen automatisch in deinem Kalender.</p>
        {links.map((l) => (
          <a key={l.key} href={l.href} target={l.key === "apple" ? undefined : "_blank"} rel="noopener nofollow"><b>{l.label}</b>{l.hint && <small>{l.hint}</small>}</a>
        ))}
      </div>
    </details>
  );
}
