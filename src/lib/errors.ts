// Übersetzt Fehlercodes aus den Datenbankfunktionen in verständliche Meldungen.
const MAP: Record<string, string> = {
  INVALID_EMAIL: "Bitte eine gültige E-Mail-Adresse angeben.",
  EMPTY_CART: "Der Warenkorb ist leer.",
  MIXED_AREAS: "Bitte Tickets verschiedener Veranstalter in getrennten Bestellungen kaufen.",
  ITEM_NOT_FOUND: "Ein Artikel ist nicht mehr verfügbar. Bitte den Warenkorb prüfen.",
  INVALID_QUANTITY: "Ungültige Anzahl.",
  EVENT_NOT_ON_SALE: "Für diese Veranstaltung läuft gerade kein Verkauf.",
  SALES_NOT_STARTED: "Der Vorverkauf hat noch nicht begonnen.",
  SALES_ENDED: "Der Vorverkauf ist beendet.",
  CATEGORY_INACTIVE: "Diese Ticketkategorie ist nicht mehr verfügbar.",
  PACKAGE_INACTIVE: "Dieses Paket ist nicht mehr verfügbar.",
  ADDON_INACTIVE: "Eine Zusatzleistung ist nicht mehr verfügbar.",
  ADDON_EVENT_MISMATCH: "Eine Zusatzleistung passt nicht zur Veranstaltung.",
  MAX_PER_ORDER: "Zu viele Tickets in einer Bestellung für diese Veranstaltung.",
  INVALID_DISCOUNT_CODE: "Der Rabattcode ist ungültig oder abgelaufen.",
  INVALID_VOUCHER: "Der Gutschein ist ungültig, abgelaufen oder bereits eingelöst.",
  VOUCHER_OTHER_AREA: "Dieser Gutschein gilt nur für Veranstaltungen eines anderen Veranstalters.",
  INVALID_VOUCHER_DELIVERY: "Bitte wähle aus, wie der Gutschein ankommen soll.",
  SHIPPING_ADDRESS_MISSING: "Für den Versand per Post fehlt die Adresse.",
  INVALID_VOUCHER_AMOUNT: "Gutscheine gibt es von 5 € bis 1.000 €.",
  INVALID_NAME: "Bitte Vor- und Nachnamen angeben.",
  TICKET_NOT_FOUND: "Ticket nicht gefunden.",
  NOT_OWNER: "Dieses Ticket gehört nicht zu deinem Konto.",
  TICKET_NOT_TRANSFERABLE: "Dieses Ticket kann nicht mehr umgeschrieben werden.",
  TOO_LATE: "Umschreiben ist nur bis zum Einlassbeginn möglich.",
  SHIFT_CLOSED: "Diese Kassenschicht ist geschlossen. Bitte die Kasse neu öffnen.",
  INVALID_METHOD: "Bitte eine Zahlart wählen.",
  TABLES_NOT_BOOKABLE: "Für diese Veranstaltung können gerade keine Tische reserviert werden.",
  TABLE_NOT_FOUND: "Dieser Tisch ist nicht buchbar.",
  TABLE_TAKEN: "Dieser Tisch ist leider gerade vergeben worden. Bitte einen anderen wählen.",
  REQUEST_ONLY: "Diese Lounge ist nur auf Anfrage buchbar. Bitte über „Anfrage senden“ anfragen.",
  INVALID_GUESTS: "Bitte eine passende Personenzahl für den Tisch angeben.",
  WRONG_AREA: "Diese Veranstaltung gehört zu einem anderen Haus als die geöffnete Kasse.",
};

export function friendlyError(message: string | undefined | null): string {
  if (!message) return "Unbekannter Fehler.";
  const [code, detail] = message.split(":");
  if (code === "SOLD_OUT") return `Leider nicht mehr genug verfügbar: ${detail ?? ""}`.trim();
  if (code === "CATEGORY_ENDED") return `${detail ?? "Dieser Preis"} ist leider abgelaufen. Bitte den Warenkorb prüfen.`;
  if (code === "CATEGORY_NOT_STARTED") return `${detail ?? "Diese Kategorie"} ist noch nicht im Verkauf.`;
  return MAP[code] ?? "Da ist etwas schiefgelaufen. Bitte versuche es noch einmal.";
}
