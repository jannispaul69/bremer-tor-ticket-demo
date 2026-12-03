import "server-only";
import { redirect } from "next/navigation";
import { currentUser } from "./supabase/server";
import { adminDb } from "./supabase/admin";
import { homeOf, permsOf, roleLabel, type Perm } from "./roles";
import type { Area } from "./types";

export type StaffCtx = {
  userId: string; email: string; name: string | null;
  /** Rollen-Schlüssel aus src/lib/roles.ts, z. B. ["box_office", "scanner"] */
  roles: string[];
  perms: Perm[];
  /** Startseite der ranghöchsten Rolle */
  home: string;
  roleText: string;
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
  const roles: string[] = s.roles?.length ? s.roles : s.role ? [s.role] : [];
  const all = roles.includes("admin") || (s.area_ids ?? []).length === 0;
  // Ausgeblendete Bereiche (z. B. Seebühne, Brinkumer 3Days) erscheinen nicht in Filtern und Auswertungen.
  const { data: areas } = await db.from("areas").select("*").eq("active", true).order("sort");
  return {
    userId: user.id, email: user.email ?? "", name: s.name, roles, perms: permsOf(roles), home: homeOf(roles),
    roleText: roles.map(roleLabel).join(" + ") || "ohne Rolle",
    areaIds: all ? null : s.area_ids,
    areas: ((areas ?? []) as Area[]).filter((a) => all || s.area_ids.includes(a.id)),
  };
}

export const can = (staff: StaffCtx | null, perm: Perm) => !!staff && staff.perms.includes(perm);

/** Seite/Aktion nur mit diesem Recht. Ohne Login zur Anmeldung, ohne Recht zur eigenen Startseite. */
export async function requirePerm(perm: Perm) {
  const s = await getStaff();
  if (!s) redirect("/admin/login");
  if (!s.perms.includes(perm)) redirect(s.home.startsWith("/admin/login") || s.home === "/admin" ? "/admin/login?fehlt=recht" : s.home);
  return s;
}

/**
 * Älterer Aufruf: ohne Argument = Zugang zur Verwaltung (Recht "dashboard"),
 * mit Rollenliste = eine der Rollen nötig (["admin"] etc.).
 */
export async function requireStaff(roles?: string[]) {
  if (!roles) return requirePerm("dashboard");
  const s = await getStaff();
  if (!s) redirect("/admin/login");
  if (!s.roles.some((r) => roles.includes(r))) redirect(s.home === "/admin" ? "/admin/login?fehlt=recht" : s.home);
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
