/** Gutschein-Designs. `id` wird am Gutschein gespeichert (vouchers.design). */
export const VOUCHER_DESIGNS = [
  { id: "classic", name: "Klassisch", accent: "#c8a96a", note: "Anthrazit mit Gold" },
  { id: "festlich", name: "Weihnachten", accent: "#c0392b", note: "Tannengrün und Rot" },
  { id: "geburtstag", name: "Geburtstag", accent: "#f5a623", note: "Konfetti" },
  { id: "party", name: "Party", accent: "#b05cff", note: "Neon-Abend" },
  { id: "liebe", name: "Für zwei", accent: "#e88aa2", note: "Hochzeit, Jahrestag" },
  { id: "danke", name: "Danke", accent: "#7fb38a", note: "Hell und ruhig" },
] as const;
export type VoucherDesignId = (typeof VOUCHER_DESIGNS)[number]["id"];
export const designOf = (id: string | null | undefined) => VOUCHER_DESIGNS.find((d) => d.id === id) ?? VOUCHER_DESIGNS[0];

export const VOUCHER_DELIVERY = {
  email: { name: "Per E-Mail", note: "Sofort als Link und zum Weiterleiten" },
  print: { name: "Zum Selbstdrucken", note: "Druckvorlage sofort nach dem Kauf" },
  post: { name: "Per Post", note: "Gedruckte Karte im Umschlag, 2 bis 4 Werktage" },
} as const;

export const HOUSE_NAMES = ["Bremer Tor bei Schierenbeck", "Bremer Tor Event", "Hudson Eventloft", "Waldbühne Bremen"];
