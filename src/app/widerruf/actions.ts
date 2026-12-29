"use server";
import { z } from "zod";
import { adminDb } from "@/lib/supabase/admin";
import { esc, mailLayout, sendMail } from "@/lib/email";
import { dateLong } from "@/lib/format";

const Body = z.object({ name: z.string().trim().min(2).max(120), contract: z.string().trim().min(3).max(200), email: z.string().trim().toLowerCase().email().max(200) });
export type WithdrawResult = { ok: true; at: string; mailed: boolean } | { ok: false; error: string };

/** Widerruf entgegennehmen (§ 356a BGB). Prüft nicht, ob er wirksam ist: bestätigt wird nur der Eingang. */
export async function submitWithdrawal(input: { name: string; contract: string; email: string; website?: string }): Promise<WithdrawResult> {
  const p = Body.safeParse(input);
  if (!p.success) return { ok: false, error: "Bitte Name, Bestellnummer oder Gutscheincode und eine gültige E-Mail-Adresse angeben." };
  if (input.website) return { ok: false, error: "Der Widerruf konnte nicht übermittelt werden." }; // unsichtbares Feld, füllen nur Bots aus
  const { name, contract, email } = p.data;
  const db = adminDb();
  // Schutz vor Massenmails an fremde Adressen
  const { count } = await db.from("withdrawals").select("id", { count: "exact", head: true }).eq("email", email).gte("created_at", new Date(Date.now() - 3600e3).toISOString());
  if ((count ?? 0) >= 5) return { ok: false, error: "Zu viele Anfragen in kurzer Zeit. Du kannst deinen Widerruf auch per E-Mail an info@bremer-tor.de schicken." };

  // Bestellung zuordnen: Bestellnummer oder Gutscheincode, nur wenn auch die E-Mail passt
  const no = contract.toUpperCase().match(/BTT-\d+/)?.[0], code = contract.toUpperCase().match(/GS-[A-Z0-9]+-[A-Z0-9]+/)?.[0];
  let order: { id: string; area_id: string } | null = null;
  const orderId = !no && code ? (await db.from("vouchers").select("order_id").eq("code", code).maybeSingle()).data?.order_id : null;
  if (no || orderId) {
    const q = db.from("orders").select("id, area_id, customers(email)");
    const { data } = await (no ? q.eq("order_no", no) : q.eq("id", orderId)).maybeSingle();
    const o = data as unknown as { id: string; area_id: string; customers: { email: string } } | null;
    if (o && o.customers.email.toLowerCase() === email) order = { id: o.id, area_id: o.area_id };
  }
  const { data: row, error } = await db.from("withdrawals").insert({ name, contract_ref: contract, email, order_id: order?.id ?? null, area_id: order?.area_id ?? null }).select("id, created_at").single();
  if (error || !row) return { ok: false, error: "Der Widerruf konnte nicht gespeichert werden. Bitte versuche es noch einmal oder schreib an info@bremer-tor.de." };

  const at = `${dateLong(row.created_at)}, ${new Date(row.created_at).toLocaleTimeString("de-DE", { timeZone: "Europe/Berlin" })} Uhr`;
  const body = `<p>Vertrag: <b>${esc(contract)}</b><br>Name: ${esc(name)}<br>E-Mail: ${esc(email)}<br>Eingegangen: <b>${esc(at)}</b></p>`;
  const mail = await sendMail(email, "Eingangsbestätigung deines Widerrufs", mailLayout(`<h2 style="margin:0 0 8px">Dein Widerruf ist eingegangen</h2>
    <p>Du hast erklärt: „Hiermit widerrufe ich den unten genannten Vertrag.“</p>${body}
    <p>Diese Nachricht bestätigt nur den Eingang. Wir prüfen den Widerruf und melden uns bei dir.</p>`), { areaId: order?.area_id, refId: row.id });
  const mailed = mail.ok && !mail.dryRun;
  if (mailed) await db.from("withdrawals").update({ mail_ok: true }).eq("id", row.id);
  await sendMail("info@bremer-tor.de", `Widerruf eingegangen: ${contract.slice(0, 60)}`, mailLayout(`<h2 style="margin:0 0 8px">Neuer Widerruf</h2>${body}<p>Bearbeiten in der Verwaltung unter „Rechnungen & Widerrufe“.</p>`), { areaId: order?.area_id, refId: row.id });
  return { ok: true, at, mailed };
}
