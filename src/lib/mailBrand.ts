import "server-only";
import { adminDb } from "./supabase/admin";
import { siteUrl } from "./mode";
import { BREMER_TOR_LOGO, HOUSE_LOGOS } from "./areaLogos";
import type { Area } from "./types";

/**
 * Absender-Design einer Mail: je Haus (Logo, Akzentfarbe, Kopfbild, Adresse, Social Links) oder allgemein
 * „Bremer Tor Tickets“ mit allen Häusern. Wird von mailLayout() gezeichnet.
 */
export type MailBrand = {
  name: string;
  accent: string;
  /** absolute URL, PNG/JPG (WebP zeigen nicht alle Mailprogramme) */
  logo: string | null;
  /** Logos aller Häuser für die allgemeine Variante */
  houses?: { name: string; logo: string; url: string }[];
  hero: string | null;
  address: string | null;
  links: { label: string; href: string }[];
};

const abs = (u: string | null | undefined) => (!u ? null : /^https?:\/\//.test(u) ? u : `${siteUrl()}${u.startsWith("/") ? "" : "/"}${u}`);
/** Mail-taugliche Logo-Datei: .webp der eigenen Logos durch .png ersetzen. */
export const mailLogo = (u: string | null | undefined) => abs(u?.replace(/^(\/logos\/[a-z0-9-]+)\.webp$/, "$1.png") ?? null);

export const BTT_ACCENT = "#d4af37";

export async function mailBrand(areaId: string | null | undefined): Promise<MailBrand> {
  const db = adminDb();
  if (areaId) {
    const { data } = await db.from("areas").select("*").eq("id", areaId).maybeSingle();
    const a = data as Area | null;
    if (a) {
      const links = [
        a.website_url && { label: "Website", href: a.website_url },
        { label: "Alle Termine", href: `${siteUrl()}/haus/${a.slug}` },
        a.instagram_url && { label: "Instagram", href: a.instagram_url },
        a.facebook_url && { label: "Facebook", href: a.facebook_url },
      ].filter(Boolean) as { label: string; href: string }[];
      return {
        name: a.name, accent: a.accent || BTT_ACCENT, logo: mailLogo(a.logo_url),
        hero: a.hero_image_url && /^https?:\/\/|^\//.test(a.hero_image_url) && !/\.webp($|\?)/.test(a.hero_image_url) ? abs(a.hero_image_url) : null,
        address: a.address, links,
      };
    }
  }
  return {
    name: "Bremer Tor Tickets", accent: BTT_ACCENT, logo: null, hero: null, address: null,
    houses: HOUSE_LOGOS.map((h) => ({ name: h.name, logo: h.src === BREMER_TOR_LOGO ? h.src : mailLogo(h.src)!, url: `${siteUrl()}/haus/${h.slug}` })),
    links: [{ label: "Alle Veranstaltungen", href: siteUrl() }, { label: "Gutscheine", href: `${siteUrl()}/gutscheine` }],
  };
}
