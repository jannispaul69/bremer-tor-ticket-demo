"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { adminDb } from "@/lib/supabase/admin";
import { canArea, requirePerm } from "@/lib/staff";
import { campaignHtml, loadNlEvents, sendCampaign } from "@/lib/newsletter";
import { sendMail } from "@/lib/email";
import { sendDueReminders } from "@/lib/reminders";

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
  const events = await loadNlEvents(c.event_ids);
  await sendMail(c.staff.email, `[Test] ${c.subject}`, campaignHtml({ ...c, events, first_name: c.staff.name, token: "0".repeat(32) }), { kind: "newsletter", areaId: c.area_id });
  redirect(`${c.back}${c.back.includes("?") ? "&" : "?"}ok=test#neu`);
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
  const n = await sendCampaign({ id: row.id, area_id: c.area_id, subject: c.subject, body: c.body, event_ids: c.event_ids, accent: c.accent });
  await db.from("newsletter_campaigns").update({ status: "sent", recipients: n, sent_at: new Date().toISOString() }).eq("id", row.id);
  revalidatePath("/admin/newsletter");
  redirect(`${c.back}${c.back.includes("?") ? "&" : "?"}ok=gesendet&n=${n}`);
}

export async function runReminders(f: FormData) {
  await requirePerm("newsletter");
  const n = await sendDueReminders();
  const back = s(f, "back", 200) || "/admin/newsletter";
  revalidatePath("/admin/newsletter");
  redirect(`${back}${back.includes("?") ? "&" : "?"}ok=erinnert&n=${n}#erinnerungen`);
}
