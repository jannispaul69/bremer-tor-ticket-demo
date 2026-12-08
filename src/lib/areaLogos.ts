/**
 * Logos der Häuser (von Jannis, 08.12.2026). Dateien in public/logos/<slug>.webp|.png (weiß/rot, für dunklen Grund)
 * und <slug>-dunkel.png (Weiß durch Anthrazit ersetzt, für Druck auf hellem Papier).
 * Bremer Tor hat noch kein eigenes Logo geliefert und nutzt weiter das Logo von bremer-tor.de.
 */
export const BREMER_TOR_LOGO = "https://static.wixstatic.com/media/414c6d_d6333cf8d7f54ff68405f35c9ebe5b3f~mv2.png/v1/crop/x_3,y_0,w_400,h_163/fill/w_380,h_154,al_c,q_85/Logo_BTE_Schierenbeck.png";

/** Alle Häuser für Gutscheine („gilt in allen Häusern“), in der Reihenfolge der Startseite. */
export const HOUSE_LOGOS: { slug: string; name: string; src: string }[] = [
  { slug: "bremer-tor-event", name: "Bremer Tor Event", src: "/logos/bremer-tor-event.webp" },
  { slug: "bremer-tor", name: "Bremer Tor", src: BREMER_TOR_LOGO },
  { slug: "hudson-eventloft", name: "Hudson Eventloft", src: "/logos/hudson-eventloft.webp" },
  { slug: "waldbuehne-bremen", name: "Waldbühne Bremen", src: "/logos/waldbuehne-bremen.webp" },
];

/** Druckvariante eines Logos (dunkel auf hell), falls es eine gibt; sonst null. */
export function printLogo(url: string | null | undefined): string | null {
  const m = url?.match(/^\/logos\/([a-z0-9-]+)\.(webp|png)$/);
  return m ? `/logos/${m[1]}-dunkel.png` : null;
}
