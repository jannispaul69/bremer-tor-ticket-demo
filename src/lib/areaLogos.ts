/**
 * Logos der Häuser (von Jannis, 08.12.2026). Dateien in public/logos/<slug>.webp|.png (weiß/rot, für dunklen Grund)
 * und <slug>-dunkel.png (Weiß durch Anthrazit ersetzt, für Druck auf hellem Papier).
 * Slug und Name: „bremer-tor“ ist das Haus in Delmenhorst (Bremer Tor bei Schierenbeck), „bremer-tor-event“ sind die
 * Veranstaltungen an wechselnden Orten (Festival, Bassum …). Umbenannt am 29.12.2026, die Slugs blieben gleich.
 */
/** Logo des Shops „Bremer Tor Tickets“ (von Jannis, 29.12.2026): weiß für dunklen Grund, -dunkel für hellen Grund, PNG für Mails. */
export const BTT_LOGO = "/logos/bremer-tor-tickets.svg";
export const BTT_LOGO_PNG = "/logos/bremer-tor-tickets.png";
/** Bildmarke (Ticket), gleiche Datei wie das Favicon (src/app/icon.svg). */
export const BTT_ICON = "/icon.svg";

/** Alle Häuser für Gutscheine („gilt in allen Häusern“), in der Reihenfolge der Startseite. */
export const HOUSE_LOGOS: { slug: string; name: string; src: string }[] = [
  { slug: "bremer-tor", name: "Bremer Tor bei Schierenbeck", src: "/logos/bremer-tor.webp" },
  { slug: "bremer-tor-event", name: "Bremer Tor Event", src: "/logos/bremer-tor-event.webp" },
  { slug: "hudson-eventloft", name: "Hudson Eventloft", src: "/logos/hudson-eventloft.webp" },
  { slug: "waldbuehne-bremen", name: "Waldbühne Bremen", src: "/logos/waldbuehne-bremen.webp" },
];

/** Druckvariante eines Logos (dunkel auf hell), falls es eine gibt; sonst null. */
export function printLogo(url: string | null | undefined): string | null {
  const m = url?.match(/^\/logos\/([a-z0-9-]+)\.(webp|png)$/);
  return m ? `/logos/${m[1]}-dunkel.png` : null;
}
