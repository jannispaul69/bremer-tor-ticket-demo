// Navigation der Verwaltung: in Gruppen, mit einfachen Namen und einem Satz, wofür die Seite da ist.
// Wird von Seitenleiste, Handy-Menü und Suche (Strg+K) gemeinsam genutzt. Sichtbar ist nur, wofür die Rolle das Recht hat.
import {
  Armchair, BellRing, CalendarDays, CalendarPlus, CreditCard, ChartNoAxesColumn, Crown, DoorOpen, Gift, GlassWater, Images, Link2, Mail,
  FileText, PartyPopper, Receipt, RefreshCw, ScanLine, Sparkles, Store, UserRoundCog, UsersRound, Wallet, Wine, TicketPercent, Send,
  type LucideIcon,
} from "lucide-react";
import type { Perm } from "@/lib/roles";

export type NavItem = { href: string; label: string; short?: string; desc: string; Icon: LucideIcon; perm: Perm; app?: boolean; keywords?: string };
export type NavGroup = { title: string; items: NavItem[] };

export const NAV: NavGroup[] = [
  {
    title: "Start",
    items: [{ href: "/admin", label: "Übersicht", short: "Start", desc: "Umsatz, verkaufte Tickets und die nächsten Termine auf einen Blick", Icon: ChartNoAxesColumn, perm: "dashboard", keywords: "dashboard umsatz zahlen" }],
  },
  {
    title: "Vor Ort",
    items: [
      { href: "/einlass", label: "Tickets scannen", short: "Scanner", desc: "Am Eingang Tickets prüfen und Gäste einlassen", Icon: ScanLine, perm: "scan", app: true, keywords: "einlass scanner qr" },
      { href: "/kasse", label: "Abendkasse", short: "Kasse", desc: "Tickets vor Ort verkaufen, bar oder mit Karte", Icon: Store, perm: "pos", app: true, keywords: "verkaufen bar karte" },
      { href: "/vip", label: "VIP-App", short: "VIP", desc: "Bestellungen und Rufe von den VIP-Tischen annehmen", Icon: BellRing, perm: "vip.serve", app: true, keywords: "service tisch" },
      { href: "/admin/freigetraenk", label: "Freigetränk einlösen", short: "Getränk", desc: "QR-Code eines Gastes scannen und das Freigetränk ausgeben", Icon: GlassWater, perm: "drinks", keywords: "newsletter drink" },
    ],
  },
  {
    title: "Verkauf",
    items: [
      { href: "/admin/veranstaltungen", label: "Veranstaltungen", short: "Events", desc: "Events anlegen, Preise und Ticketarten pflegen, Verkauf starten", Icon: CalendarDays, perm: "events", keywords: "event termin konzert party" },
      { href: "/admin/bestellungen", label: "Bestellungen", desc: "Bestellungen finden, Tickets neu senden, stornieren", Icon: Receipt, perm: "orders", keywords: "order storno erstatten" },
      { href: "/admin/rechnungen", label: "Rechnungen & Widerrufe", short: "Rechnungen", desc: "Rechnungen mit MwSt., Stornos, eingegangene Widerrufe und CSV für die Buchhaltung", Icon: FileText, perm: "orders", keywords: "rechnung steuer mwst widerruf buchhaltung" },
      { href: "/admin/kunden", label: "Kunden", desc: "Gäste suchen, Kaufhistorie ansehen, Liste exportieren", Icon: UsersRound, perm: "customers", keywords: "gast kunde export" },
      { href: "/admin/gutscheine", label: "Gutscheine & Rabatte", short: "Gutscheine", desc: "Gutscheine prüfen und Rabattcodes anlegen", Icon: Gift, perm: "vouchers", keywords: "rabatt code" },
      { href: "/admin/extras", label: "Extras", desc: "Zusatzangebote wie Parken oder Garderobe, die beim Kauf angeboten werden", Icon: Sparkles, perm: "addons", keywords: "upsell zusatz parken garderobe" },
    ],
  },
  {
    title: "Tische & VIP",
    items: [
      { href: "/admin/tische", label: "Tischreservierungen", short: "Tische", desc: "Reservierte Tische ansehen, eintragen und Gäste abhaken", Icon: Armchair, perm: "tables", keywords: "reservierung tisch" },
      { href: "/admin/lounges", label: "VIP-Lounges", short: "Lounges", desc: "Lounges mit Bildern, Preisen und Bedingungen pflegen", Icon: Crown, perm: "tables", keywords: "lounge" },
      { href: "/admin/vip", label: "VIP-Service einrichten", short: "VIP-Service", desc: "Bereiche, Tische, QR-Codes und Getränkekarte für den Tisch-Service", Icon: Wine, perm: "vip.manage", keywords: "qr karte getränke" },
    ],
  },
  {
    title: "Werbung & Kontakt",
    items: [
      { href: "/admin/newsletter", label: "Newsletter & Mails", short: "Mails", desc: "Newsletter schreiben, Erinnerungsmails und Versandprotokoll", Icon: Mail, perm: "newsletter", keywords: "email mail" },
      { href: "/admin/anfragen", label: "Anfragen Feiern", short: "Anfragen", desc: "Anfragen für Feiern und Gruppen bearbeiten", Icon: PartyPopper, perm: "leads", keywords: "feier gruppe anfrage" },
      { href: "/admin/galerie", label: "Bildergalerie", short: "Fotos", desc: "Fotos vom Fotografen freigeben und veröffentlichen", Icon: Images, perm: "gallery", keywords: "fotos bilder fotograf" },
      { href: "/admin/tracking", label: "Tracking & Links", short: "Tracking", desc: "Werbe-Links erstellen und sehen, woher Bestellungen kommen", Icon: Link2, perm: "tracking", keywords: "utm meta tiktok google" },
    ],
  },
  {
    title: "Auswertung",
    items: [
      { href: "/admin/einlass", label: "Einlass-Auswertung", short: "Einlass", desc: "Wie viele Gäste wann gekommen sind, je Veranstaltung", Icon: DoorOpen, perm: "entry.report", keywords: "check-in" },
      { href: "/admin/kasse", label: "Kassenschichten", short: "Kasse", desc: "Kassenberichte und Schichten der Abendkasse", Icon: Wallet, perm: "pos.manage", keywords: "kassensturz bericht" },
    ],
  },
  {
    title: "Einstellungen",
    items: [
      { href: "/admin/team", label: "Team & Häuser", short: "Team", desc: "Mitarbeiter einladen, Rollen vergeben, Angaben der Häuser pflegen", Icon: UserRoundCog, perm: "team", keywords: "mitarbeiter rolle bereich haus" },
      { href: "/admin/zahlung", label: "Zahlung", desc: "Prüfen, ob Stripe verbunden ist und Zahlungen ankommen", Icon: CreditCard, perm: "team", keywords: "stripe paypal bezahlen konto" },
      { href: "/admin/mevnt", label: "Mevnt-Abgleich", short: "Mevnt", desc: "Veranstaltungen automatisch an Mevnt übertragen", Icon: RefreshCw, perm: "events", keywords: "sync" },
    ],
  },
];

/** Häufige Aufgaben als direkte Abkürzung (Startseite und Suche). */
export const ACTIONS: { href: string; label: string; desc: string; Icon: LucideIcon; perm: Perm }[] = [
  { href: "/admin/veranstaltungen/neu", label: "Neue Veranstaltung", desc: "In wenigen Schritten ein Event in den Verkauf bringen", Icon: CalendarPlus, perm: "events" },
  { href: "/einlass", label: "Tickets scannen", desc: "Scanner für den Eingang öffnen", Icon: ScanLine, perm: "scan" },
  { href: "/kasse", label: "Abendkasse öffnen", desc: "Tickets vor Ort verkaufen", Icon: Store, perm: "pos" },
  { href: "/admin/bestellungen", label: "Bestellung suchen", desc: "Nach Name, E-Mail oder Ticketnummer", Icon: Receipt, perm: "orders" },
  { href: "/admin/gutscheine#neu", label: "Rabattcode anlegen", desc: "Code für eine Aktion erstellen", Icon: TicketPercent, perm: "vouchers" },
  { href: "/admin/newsletter#neu", label: "Newsletter schreiben", desc: "Neue Mail an Abonnenten", Icon: Send, perm: "newsletter" },
];

export const ALL_ITEMS = NAV.flatMap((g) => g.items.map((i) => ({ ...i, group: g.title })));

export function navFor(perms: Perm[]) {
  return NAV.map((g) => ({ ...g, items: g.items.filter((i) => perms.includes(i.perm)) })).filter((g) => g.items.length > 0);
}

export function currentItem(path: string) {
  // Längster passender Pfad gewinnt (z. B. /admin/vip vor /admin)
  return [...ALL_ITEMS].sort((a, b) => b.href.length - a.href.length).find((i) => (i.href === "/admin" ? path === "/admin" : path === i.href || path.startsWith(i.href + "/")));
}
