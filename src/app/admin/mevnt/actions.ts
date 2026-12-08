"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { adminDb } from "@/lib/supabase/admin";
import { canArea, requirePerm } from "@/lib/staff";
import { syncEventToMevnt, syncUpcomingToMevnt } from "@/lib/mevnt";

const s = (f: FormData, k: string, max = 120) => String(f.get(k) ?? "").trim().slice(0, max);

export async function syncAll(f: FormData) {
  const staff = await requirePerm("events");
  const r = await syncUpcomingToMevnt(staff.areaIds ?? undefined);
  revalidatePath("/admin/mevnt");
  redirect(`${s(f, "back", 200) || "/admin/mevnt"}${s(f, "back", 200).includes("?") ? "&" : "?"}ok=${r.ok}&fehler=${r.failed}`);
}

export async function syncOne(f: FormData) {
  const staff = await requirePerm("events");
  const id = s(f, "id", 40);
  const { data: e } = await adminDb().from("events").select("area_id").eq("id", id).maybeSingle();
  if (!e || !canArea(staff, e.area_id)) throw new Error("Keine Berechtigung.");
  const r = await syncEventToMevnt(id);
  revalidatePath("/admin/mevnt");
  redirect(`/admin/mevnt?${r.ok ? `ok=1&aktion=${r.action}` : "fehler=1"}#e-${id}`);
}

export async function saveMapping(f: FormData) {
  const staff = await requirePerm("events");
  const id = s(f, "area_id", 40);
  if (!canArea(staff, id)) throw new Error("Keine Berechtigung.");
  await adminDb().from("areas").update({ mevnt_location: s(f, "mevnt_location") || null, mevnt_city: s(f, "mevnt_city") || null }).eq("id", id);
  revalidatePath("/admin/mevnt");
  redirect("/admin/mevnt?ok=zuordnung#zuordnung");
}
