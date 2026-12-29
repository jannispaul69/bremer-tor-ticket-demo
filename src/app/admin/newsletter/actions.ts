"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { adminDb } from "@/lib/supabase/admin";
import { canArea, requirePerm } from "@/lib/staff";
import { campaignHtml, loadNlEvents, sendCampaign } from "@/lib/newsletter";
import { mailProvider, sendMail } from "@/lib/email";
import { sendDueReminders } from "@/lib/reminders";
import { mailBrand } from "@/lib/mailBrand";

const s = (f: FormData, k: string, max = 5000) => String(f.get(k) ?? "").trim().slice(0, max);
const uuid = (v: string) => /^[0-9a-f-]{36}$/i.test(v);

async function readCampaign(f: FormData) {
  const staff = await requirePerm("newsletter");
  const area = s(f, "area_id");
  const area_id = area && area !== "alle" ? area : null;
  if (area_id ? !uuid(area_id) || !canArea(staff, area_id) : staff.areaIds !== null) throw new Error("Keine Berechtigung für dieses Segment.");
  const subject = s(f, "subject", 150), body = s(f, "body", 8000);
  const event_ids = f.getAll("event").map(String).filter(uuid).slice(0, 6);
  const back = s(f, "back", 200) || "/admin/newsletter";
  if (!subject || !body) redirect(`${back}${back.includes("?") ? "&" : "?"}fehler=leer#neu`);
  const accent = area_id ? staff.areas.find((a) => a.id === area_id)?.accent : undefined;
  return { staff, area_id, subject, body, event_ids, back, accent };
}

export async function testCampaign(f: FormData) {
  const c = await readCampaign(f);
  const [events, brand] = await Promise.all([loadNlEvents(c.event_ids), mailBrand(c.area_id)]);
  const r = await sendMail(c.staff.email, `[Test] ${c.subject}`, campaignHtml({ ...c, events, brand, first_name: c.staff.name, token: "0".repeat(32) }), { kind: "newsletter", areaId: c.area_id });
  redirect(`${c.back}${c.back.includes("?") ? "&" : "?"}${r.ok ? "ok=test" : "fehler=versand"}#neu`);
}

export async function sendCampaignAction(f: FormData) {
  const c = await readCampaign(f);
  if (f.get("confirm") !== "on") redirect(`${c.back}${c.back.includes("?") ? "&" : "?"}fehler=bestaetigen#neu`);
  const db = adminDb();
  const { data: row, error } = await db.from("newsletter_campaigns").insert({
    area_id: c.area_id, subject: c.subject, body: c.body, event_ids: c.event_ids, status: "sending",
    created_by: c.staff.userId, created_by_name: c.staff.name ?? c.staff.email,
  }).select("id").single();
  if (error || !row) throw new Error(error?.message ?? "Speichern fehlgeschlagen");
  // Nur der Cron /api/cron/mails verschickt (gestaffelt, kein Doppelversand). Ohne Mail-Anbieter sofort als Vorschau ins Protokoll.
  const { sent: n, open } = mailProvider() ? { sent: 0, open: 1 } : await sendCampaign(row.id);
  revalidatePath("/admin/newsletter");
  redirect(`${c.back}${c.back.includes("?") ? "&" : "?"}ok=${open ? "gestaffelt" : "gesendet"}&n=${n}`);
}

export async function runReminders(f: FormData) {
  await requirePerm("newsletter");
  const n = await sendDueReminders();
  const back = s(f, "back", 200) || "/admin/newsletter";
  revalidatePath("/admin/newsletter");
  redirect(`${back}${back.includes("?") ? "&" : "?"}ok=erinnert&n=${n}#erinnerungen`);
}

// ---------------------------------------------------------------- Vorlagen
export async function saveTemplate(f: FormData) {
  const staff = await requirePerm("newsletter");
  const area = s(f, "area_id");
  const area_id = area && area !== "alle" && uuid(area) && canArea(staff, area) ? area : null;
  const back = s(f, "back", 200) || "/admin/newsletter";
  const name = s(f, "template_name", 80) || s(f, "subject", 80);
  const subject = s(f, "subject", 150), body = s(f, "body", 8000);
  if (!subject || !body) redirect(`${back}${back.includes("?") ? "&" : "?"}fehler=leer#neu`);
  const { data } = await adminDb().from("newsletter_templates").insert({ area_id, name, subject, body, created_by_name: staff.name ?? staff.email }).select("id").single();
  revalidatePath("/admin/newsletter");
  redirect(`${back}${back.includes("?") ? "&" : "?"}ok=vorlage&vorlage=${data?.id ?? ""}#neu`);
}

export async function deleteTemplate(f: FormData) {
  const staff = await requirePerm("newsletter");
  const id = s(f, "id", 40);
  const back = s(f, "back", 200) || "/admin/newsletter";
  if (uuid(id)) {
    const db = adminDb();
    const { data: t } = await db.from("newsletter_templates").select("area_id").eq("id", id).maybeSingle();
    if (t && (t.area_id ? canArea(staff, t.area_id) : staff.areaIds === null)) await db.from("newsletter_templates").delete().eq("id", id);
  }
  revalidatePath("/admin/newsletter");
  redirect(`${back}#vorlagen`);
}

// ---------------------------------------------------------------- Freigetränk
export async function saveDrinkSettings(f: FormData) {
  const staff = await requirePerm("newsletter");
  const id = s(f, "area_id", 40);
  const back = s(f, "back", 200) || "/admin/newsletter";
  if (!uuid(id) || !canArea(staff, id)) throw new Error("Keine Berechtigung für dieses Haus.");
  const pin = s(f, "drink_pin", 10).replace(/\D/g, "");
  if (pin && (pin.length < 4 || pin.length > 6)) redirect(`${back}${back.includes("?") ? "&" : "?"}fehler=pin#freigetraenk`);
  await adminDb().from("areas").update({ nl_drink: f.get("nl_drink") === "on", drink_pin: pin || null }).eq("id", id);
  revalidatePath("/admin/newsletter");
  redirect(`${back}${back.includes("?") ? "&" : "?"}ok=freigetraenk#freigetraenk`);
}
