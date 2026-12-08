import { dateLong, time } from "./format";

/** Fertige Start-Vorlagen für Newsletter (zusätzlich zu den in der Verwaltung gespeicherten). {vorname} wird je Empfänger ersetzt. */
export const BUILTIN_TEMPLATES: { key: string; name: string; subject: string; body: string }[] = [
  {
    key: "wochenende", name: "Wochenend-Tipps",
    subject: "Dein Wochenende bei uns",
    body: "Hallo {vorname},\n\ndas Wochenende steht vor der Tür und wir haben einiges vor. Hier sind unsere Tipps für die nächsten Tage.\n\nSichere dir deine Tickets jetzt online, an der Abendkasse wird es oft knapp.\n\nWir freuen uns auf dich!",
  },
  {
    key: "vorverkauf", name: "Vorverkaufsstart",
    subject: "Vorverkauf gestartet: jetzt Tickets sichern",
    body: "Hallo {vorname},\n\nab sofort gibt es Tickets für unsere nächsten Highlights. Als Newsletter-Leser erfährst du es zuerst.\n\nDie ersten Tickets gibt es zum Early-Bird-Preis, solange der Vorrat reicht.",
  },
  {
    key: "letzte", name: "Letzte Tickets",
    subject: "Nur noch wenige Tickets",
    body: "Hallo {vorname},\n\nfür diese Veranstaltungen gibt es nur noch wenige Tickets. Wer dabei sein will, sollte jetzt zuschlagen.",
  },
  {
    key: "saison", name: "Monatsübersicht",
    subject: "Unsere Highlights im neuen Monat",
    body: "Hallo {vorname},\n\nhier ist der Überblick über alles, was im nächsten Monat bei uns los ist: Partys, Konzerte, Genuss-Abende und mehr.\n\nTermine direkt in deinen Kalender? Auf unserer Website kannst du alle Termine abonnieren.",
  },
];

/** Vorlage „Newsletter zu dieser Veranstaltung“. */
export function eventTemplate(e: { title: string; subtitle: string | null; starts_at: string; doors_at?: string | null; venue: string | null; area_name: string }) {
  const when = `${dateLong(e.starts_at)} um ${time(e.starts_at)} Uhr`;
  return {
    subject: `${e.title}: ${dateLong(e.starts_at)} im ${e.area_name}`,
    body: `Hallo {vorname},\n\nmerk dir den Termin: ${e.title}${e.subtitle ? `, ${e.subtitle}` : ""}. Am ${when}${e.venue ? ` im ${e.venue}` : ""}${e.doors_at ? `, Einlass ab ${time(e.doors_at)} Uhr` : ""}.\n\nTickets gibt es jetzt online, mit einem Klick auf den Button unten.\n\nWir freuen uns auf dich!`,
  };
}
