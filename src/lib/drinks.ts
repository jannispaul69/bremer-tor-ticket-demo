import "server-only";
import { adminDb } from "./supabase/admin";
import { siteUrl } from "./mode";
import { esc, mailButton, mailLayout, sendMail } from "./email";
import { mailBrand } from "./mailBrand";
import { dateLong } from "./format";

/**
 * Freigetränk für neue Newsletter-Abonnenten (Wunsch Jannis, 08.12.2026):
 * Nach der Bestätigung bekommt jeder Abonnent je gewähltem Haus (bei „alle Häuser“ in jedem Haus) ein Freigetränk.
 * 3 Monate gültig, einmal einlösbar. Eingelöst wird nur vom Personal: per PIN des Hauses oder eingeloggt.
 */

export const drinkUrl = (token: string) => `${siteUrl()}/freigetraenk/${token}`;

export const DRINK_TERMS = [
  "Ein Freigetränk nach Wahl: ein Softgetränk, ein Bier oder ein Glas Sekt.",
  "Cocktails, Longdrinks und andere Mischgetränke sind ausgenommen.",
  "Einmal einlösbar, nur im genannten Haus und nur vom Personal. Keine Barauszahlung, nicht mit anderen Aktionen kombinierbar.",
];

export type DrinkVoucher = {
  id: string; token: string; area_id: string; valid_until: string; redeemed_at: string | null; redeemed_by: string | null;
  pin_fails: number; pin_locked_until: string | null; created_at: string;
  areas: { id: string; name: string; slug: string; accent: string; logo_url: string | null; drink_pin: string | null };
  newsletter_subscribers: { first_name: string | null; email: string };
};

export async function getDrinkVoucher(token: string): Promise<DrinkVoucher | null> {
  if (!/^[0-9a-f]{32}$/.test(token)) return null;
  const { data } = await adminDb().from("drink_vouchers")
    .select("*, areas(id, name, slug, accent, logo_url, drink_pin), newsletter_subscribers(first_name, email)").eq("token", token).maybeSingle();
  return (data as DrinkVoucher | null) ?? null;
}

type Sub = { id: string; email: string; first_name: string | null; area_ids: string[] };

/** Legt fehlende Freigetränke für die Häuser des Abonnenten an und schickt sie per Mail. Gibt die neuen zurück. */
export async function issueDrinks(sub: Sub) {
  const db = adminDb();
  const { data: areas } = await db.from("areas").select("id, name, nl_drink").eq("active", true).order("sort");
  const target = ((areas ?? []) as { id: string; name: string; nl_drink: boolean }[])
    .filter((a) => a.nl_drink !== false && (sub.area_ids.length === 0 || sub.area_ids.includes(a.id)));
  if (!target.length) return [];
  const { data: have } = await db.from("drink_vouchers").select("area_id").eq("subscriber_id", sub.id);
  const had = new Set(((have ?? []) as { area_id: string }[]).map((h) => h.area_id));
  const fresh: { token: string; area_id: string; name: string; valid_until: string }[] = [];
  for (const a of target.filter((t) => !had.has(t.id))) {
    const { data, error } = await db.from("drink_vouchers").insert({ subscriber_id: sub.id, area_id: a.id }).select("token, valid_until").single();
    if (!error && data) fresh.push({ token: data.token, valid_until: data.valid_until, area_id: a.id, name: a.name });
  }
  if (fresh.length) await sendDrinkMail(sub, fresh).catch((e) => console.error("[drinks] Mail", (e as Error).message));
  return fresh;
}

async function sendDrinkMail(sub: Sub, list: { token: string; area_id: string; name: string; valid_until: string }[]) {
  const brand = await mailBrand(list.length === 1 ? list[0].area_id : null);
  const one = list.length === 1;
  const buttons = list.map((v) => `<p style="margin:0 0 10px">${mailButton(drinkUrl(v.token), one ? "Freigetränk anzeigen" : `Freigetränk ${esc(v.name)}`)}</p>`).join("");
  const html = mailLayout(`
    <h2 style="margin:0 0 8px">Prost${sub.first_name ? `, ${esc(sub.first_name)}` : ""}! Dein Freigetränk wartet.</h2>
    <p>Danke, dass du unseren Newsletter abonniert hast. Als Dankeschön geht dein nächstes Getränk ${one ? `im <b>${esc(list[0].name)}</b>` : "in diesen Häusern"} auf uns.</p>
    <p style="margin:18px 0 8px">${buttons}</p>
    <p style="font-size:14px;color:#444"><b>So geht's:</b> Öffne den Link vor Ort und zeig ihn an der Bar. Das Personal löst ihn für dich ein. Bitte nicht selbst auf „Einlösen“ tippen.</p>
    <p style="font-size:13px;color:#666">Gültig bis ${esc(dateLong(list[0].valid_until))}. ${DRINK_TERMS.map(esc).join(" ")}</p>`,
    { preheader: "Dein Dankeschön für die Newsletter-Anmeldung: ein Freigetränk.", brand });
  return sendMail(sub.email, one ? `Dein Freigetränk im ${list[0].name}` : "Dein Freigetränk in unseren Häusern", html, { kind: "other", areaId: one ? list[0].area_id : null, refId: sub.id });
}
