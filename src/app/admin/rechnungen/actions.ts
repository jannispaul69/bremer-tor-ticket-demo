"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { adminDb } from "@/lib/supabase/admin";
import { canArea, requirePerm } from "@/lib/staff";

export async function saveEntity(f: FormData) {
  await requirePerm("team");
  const s = (k: string) => String(f.get(k) ?? "").trim().slice(0, 200) || null;
  const enabled = f.get("invoices_enabled") === "on";
  if (enabled && !s("vat_id") && !s("tax_number")) redirect("/admin/rechnungen?fehler=steuernummer#firmen");
  const { error } = await adminDb().from("legal_entities").update({
    street: s("street"), zip: s("zip"), city: s("city"), managing_director: s("managing_director"), register_court: s("register_court"), register_no: s("register_no"),
    vat_id: s("vat_id"), tax_number: s("tax_number"), email: s("email"), phone: s("phone"), invoices_enabled: enabled, updated_at: new Date().toISOString(),
  }).eq("id", String(f.get("id")));
  redirect(`/admin/rechnungen?${error ? "fehler=speichern" : "ok=1"}#firmen`);
}

export async function handleWithdrawal(f: FormData) {
  const staff = await requirePerm("orders.edit");
  const db = adminDb();
  const id = String(f.get("id"));
  const { data } = await db.from("withdrawals").select("id, area_id").eq("id", id).maybeSingle();
  if (!data || (data.area_id ? !canArea(staff, data.area_id) : staff.areaIds !== null)) throw new Error("Keine Berechtigung.");
  await db.from("withdrawals").update({ handled_at: new Date().toISOString(), handled_by: staff.name ?? staff.email }).eq("id", id).is("handled_at", null);
  revalidatePath("/admin/rechnungen");
}
