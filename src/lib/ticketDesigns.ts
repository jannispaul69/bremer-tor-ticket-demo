/**
 * Ticket-Designs (Motive von Jannis, 03.12.2026). Je Event wählbar unter Verwaltung > Veranstaltungen.
 * Dateien liegen in public/designs/<key>/: digital.webp (9:16), kopf.webp (Kopfbild), event.webp (16:9),
 * social.jpg (Vorschau beim Teilen), wallet/strip*.png + thumbnail*.png (Apple), wallet/hero.png (Google).
 * Druck: public/designs/druck/selbstdruck.png (A4-Ticketband), hardticket-vorne/-hinten.jpg (156 × 66 mm mit Beschnitt).
 */
export type TicketDesignKey = "live" | "party" | "premium" | "openair";

export type TicketDesign = {
  key: TicketDesignKey; label: string; hint: string;
  /** Wallet-Farben aus farben.json */
  background: string; foreground: string; accent: string;
};

export const TICKET_DESIGNS: TicketDesign[] = [
  { key: "live", label: "Live", hint: "Konzert, Bühnenlicht in Violett und Blau", background: "#101014", foreground: "#FFFFFF", accent: "#0EA5E9" },
  { key: "party", label: "Party", hint: "Club und Nacht, Lichtwellen in Pink und Blau", background: "#101014", foreground: "#FFFFFF", accent: "#A855F7" },
  { key: "premium", label: "Premium", hint: "Gala und Dinner, Goldlinien auf Schwarz", background: "#101014", foreground: "#FFFFFF", accent: "#D4AF37" },
  { key: "openair", label: "Open Air", hint: "Sommer und Waldbühne, Bühnenlicht in Grün", background: "#101014", foreground: "#FFFFFF", accent: "#22C55E" },
];

export const DEFAULT_TICKET_DESIGN: TicketDesignKey = "live";

export function ticketDesign(key: string | null | undefined): TicketDesign {
  return TICKET_DESIGNS.find((d) => d.key === key) ?? TICKET_DESIGNS[0];
}

export const designAsset = (key: string | null | undefined, file: string) => `/designs/${ticketDesign(key).key}/${file}`;

export const PRINT_ASSETS = {
  band: "/designs/druck/selbstdruck.png",
  hardFront: "/designs/druck/hardticket-vorne.jpg",
  hardBack: "/designs/druck/hardticket-hinten.jpg",
};

const rgb = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
};
export const walletColors = (key: string | null | undefined) => {
  const d = ticketDesign(key);
  return { backgroundColor: rgb(d.background), foregroundColor: rgb(d.foreground), labelColor: rgb(d.accent), hex: d.background };
};

/** Eventbild: eigenes Bild, sonst das Motiv des Ticket-Designs. */
export const eventImage = (e: { image_url: string | null; ticket_design?: string | null }) => e.image_url ?? designAsset(e.ticket_design, "event.webp");
