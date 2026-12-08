// Rollen und Rechte der Mitarbeitenden. Ohne "server-only": auch in Client-Komponenten (Navigation) nutzbar.
// Neue Rolle = ein Eintrag in ROLES; neues Recht = ein Eintrag in PERMS. Die Datenbank speichert nur die Rollen-Schlüssel
// (staff.roles text[]), eine Person kann mehrere Rollen haben (z. B. Abendkasse + Einlass).
// Bereiche (staff.area_ids) begrenzen zusätzlich, für welche Häuser die Rechte gelten (leer = alle).

export const PERMS = {
  dashboard: "Übersicht und Auswertungen",
  events: "Veranstaltungen anlegen und bearbeiten",
  orders: "Bestellungen ansehen",
  "orders.edit": "Bestellungen bearbeiten und stornieren",
  customers: "Kunden ansehen und exportieren",
  "customers.edit": "Kunden bearbeiten",
  vouchers: "Gutscheine und Rabattcodes",
  addons: "Extras (Upsells)",
  gallery: "Bildergalerie",
  leads: "Anfragen Feiern",
  tracking: "Tracking und Links",
  newsletter: "Newsletter, Erinnerungsmails und Versandprotokoll",
  "entry.report": "Einlass-Auswertung",
  scan: "Einlass scannen",
  pos: "Abendkasse: Tickets verkaufen",
  "pos.refund": "Abendkasse: Verkäufe stornieren",
  "pos.manage": "Abendkasse: Kassenberichte und Schichten aller",
  "vip.serve": "VIP-Service: Aufträge von den Tischen annehmen (VIP-App)",
  "vip.manage": "VIP-Service: Ecken, Tische, QR-Codes und Karte pflegen",
  tables: "Tischreservierungen ansehen, eintragen und Gäste abhaken",
  drinks: "Freigetränke aus dem Newsletter einlösen (QR scannen)",
  team: "Team, Rollen und Bereiche",
} as const;
export type Perm = keyof typeof PERMS;
const ALL = Object.keys(PERMS) as Perm[];

export type RoleDef = { label: string; desc: string; perms: Perm[]; home: string };

/** Reihenfolge = Rang: Die Startseite kommt von der ersten passenden Rolle. */
export const ROLES: Record<string, RoleDef> = {
  admin: { label: "Admin", desc: "Alles, auch Team und Rollen", perms: ALL, home: "/admin" },
  manager: {
    label: "Bereichsleitung", desc: "Verwaltung ihrer Bereiche, ohne Team",
    perms: ALL.filter((p) => p !== "team"), home: "/admin",
  },
  box_office_lead: {
    label: "Kassenleitung", desc: "Abendkasse, Stornos, Kassenberichte, Einlass",
    perms: ["pos", "pos.refund", "pos.manage", "scan", "orders", "drinks"], home: "/kasse",
  },
  box_office: { label: "Abendkasse", desc: "Tickets vor Ort verkaufen", perms: ["pos", "drinks"], home: "/kasse" },
  vip_host: { label: "VIP-Betreuung", desc: "Aufträge von den VIP-Tischen annehmen und servieren, Reservierungen sehen", perms: ["vip.serve", "tables", "drinks"], home: "/vip" },
  bar: { label: "Tresen", desc: "VIP-Bestellungen sehen und vorbereiten", perms: ["vip.serve", "drinks"], home: "/vip" },
  scanner: { label: "Einlass", desc: "Tickets am Eingang scannen", perms: ["scan", "drinks"], home: "/einlass" },
};
export type RoleKey = keyof typeof ROLES;

export const roleLabel = (k: string) => ROLES[k]?.label ?? k;

export function permsOf(roles: string[]): Perm[] {
  const s = new Set<Perm>();
  for (const r of roles) for (const p of ROLES[r]?.perms ?? []) s.add(p);
  return [...s];
}

export function homeOf(roles: string[]): string {
  for (const k of Object.keys(ROLES)) if (roles.includes(k)) return ROLES[k].home;
  return "/admin/login?fehlt=recht";
}

export const validRoles = (list: string[]) => [...new Set(list)].filter((r) => r in ROLES);
