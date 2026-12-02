import "server-only";
import { redirect } from "next/navigation";
import { currentUser } from "./supabase/server";
import { adminDb } from "./supabase/admin";
import type { Area } from "./types";

export type StaffCtx = {
  userId: string; email: string; name: string | null; role: "admin" | "manager" | "scanner";
  /** null = alle Bereiche */
  areaIds: string[] | null;
  areas: Area[];
};

export async function getStaff(): Promise<StaffCtx | null> {
  const user = await currentUser();
  if (!user) return null;
  const db = adminDb();
  const { data: s } = await db.from("staff").select("*").eq("user_id", user.id).maybeSingle();
  if (!s) return null;
  const all = s.role === "admin" || (s.area_ids ?? []).length === 0;
  // Ausgeblendete Bereiche (z. B. Seebühne, Brinkumer 3Days) erscheinen nicht in Filtern und Auswertungen.
  const { data: areas } = await db.from("areas").select("*").eq("active", true).order("sort");
  return {
    userId: user.id, email: user.email ?? "", name: s.name, role: s.role,
    areaIds: all ? null : s.area_ids,
    areas: ((areas ?? []) as Area[]).filter((a) => all || s.area_ids.includes(a.id)),
  };
}

export async function requireStaff(roles: StaffCtx["role"][] = ["admin", "manager"]) {
  const s = await getStaff();
  if (!s) redirect("/admin/login");
  if (!roles.includes(s.role)) redirect(s.role === "scanner" ? "/einlass" : "/admin/login?fehlt=recht");
  return s;
}

/**
 * Bereichsfilter aus der URL (?bereich=slug). "alle" bzw. leer = Gesamt über alle erlaubten Bereiche.
 * Gibt die Bereichs-IDs zurück, auf die Abfragen beschränkt werden müssen.
 */
export function scopeFor(staff: StaffCtx, bereich: string | undefined) {
  const selected = bereich && bereich !== "alle" ? staff.areas.find((a) => a.slug === bereich) ?? null : null;
  const ids = selected ? [selected.id] : staff.areas.map((a) => a.id);
  return { selected, ids, label: selected ? selected.name : staff.areaIds === null ? "Gesamt (alle Bereiche)" : "Gesamt (meine Bereiche)" };
}

export function canArea(staff: StaffCtx, areaId: string) {
  return staff.areaIds === null || staff.areaIds.includes(areaId);
}
