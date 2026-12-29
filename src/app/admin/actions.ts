"use server";
import { revalidatePath } from "next/cache";
import { adminDb } from "@/lib/supabase/admin";
import { canArea, requirePerm, requireStaff } from "@/lib/staff";
import { validRoles } from "@/lib/roles";
import { centsFromInput } from "@/lib/format";
import { sendConfirmation } from "@/lib/orders";
import { creditInvoice } from "@/lib/invoices";

async function orderGuard(orderId: string) {
  const staff = await requirePerm("orders.edit");
  const { data } = await adminDb().from("orders").select("id, area_id, status").eq("id", orderId).single();
  if (!data || !canArea(staff, data.area_id)) throw new Error("Keine Berechtigung.");
  return data;
}

export async function resendConfirmation(f: FormData) {
  const o = await orderGuard(String(f.get("id")));
  if (o.status === "paid") await sendConfirmation(o.id);
  revalidatePath("/admin/bestellungen");
}

/** Storniert Tickets und markiert die Bestellung als erstattet. Die Rückzahlung selbst erfolgt beim Zahlungsanbieter. */
export async function refundOrder(f: FormData) {
  const o = await orderGuard(String(f.get("id")));
  if (f.get("confirm") !== "STORNO") return;
  await adminDb().rpc("cancel_paid_order", { p_order_id: o.id });
  await creditInvoice(o.id, "rest", "Storno der Bestellung");
  revalidatePath("/admin/bestellungen");
}

export async function upsertAddon(f: FormData) {
  const staff = await requireStaff();
  const areaId = String(f.get("area_id"));
  if (!canArea(staff, areaId)) throw new Error("Keine Berechtigung.");
  const row = {
    area_id: areaId, name: String(f.get("name") ?? "").trim(), description: String(f.get("description") ?? "").trim() || null,
    price_cents: centsFromInput(f.get("price")), per_ticket: f.get("per_ticket") === "on", active: f.get("active") === "on",
    vat_rate: f.get("vat_rate") === "7" ? 7 : 19,
    capacity: Number(f.get("capacity")) || null, sort: Number(f.get("sort")) || 0,
  };
  if (!row.name || !Number.isFinite(row.price_cents)) return;
  const id = String(f.get("id") ?? "");
  const db = adminDb();
  if (id) await db.from("addons").update(row).eq("id", id).eq("area_id", areaId);
  else await db.from("addons").insert({ ...row, active: true });
  revalidatePath("/admin/extras");
}

export async function createDiscount(f: FormData) {
  const staff = await requireStaff();
  const areaId = String(f.get("area_id"));
  if (!canArea(staff, areaId)) throw new Error("Keine Berechtigung.");
  const kind = String(f.get("kind"));
  const value = String(f.get("value") ?? "");
  const code = String(f.get("code") ?? "").trim().toUpperCase().replace(/[^A-Z0-9-]/g, "");
  if (!code) return;
  await adminDb().from("discount_codes").insert({
    area_id: areaId, code,
    percent_off: kind === "percent" ? Math.round(Number(value.replace(",", "."))) : null,
    amount_off_cents: kind === "amount" ? centsFromInput(value) : null,
    max_uses: Number(f.get("max_uses")) || null,
    valid_until: String(f.get("valid_until") ?? "") ? new Date(String(f.get("valid_until")) + "T23:59:59+01:00").toISOString() : null,
  });
  revalidatePath("/admin/gutscheine");
}

export async function toggleDiscount(f: FormData) {
  const staff = await requireStaff();
  const db = adminDb();
  const { data } = await db.from("discount_codes").select("area_id, active").eq("id", String(f.get("id"))).single();
  if (!data || !canArea(staff, data.area_id)) return;
  await db.from("discount_codes").update({ active: !data.active }).eq("id", String(f.get("id")));
  revalidatePath("/admin/gutscheine");
}

/** Gutscheinkarte per Post als verschickt markieren (oder zurücksetzen). */
export async function markVoucherShipped(f: FormData) {
  const staff = await requirePerm("vouchers");
  const db = adminDb();
  const code = String(f.get("code"));
  const { data } = await db.from("vouchers").select("area_id, shipped_at").eq("code", code).single();
  if (!data || !canArea(staff, data.area_id)) return;
  await db.from("vouchers").update({ shipped_at: data.shipped_at ? null : new Date().toISOString() }).eq("code", code);
  revalidatePath("/admin/gutscheine");
}

export async function updateLead(f: FormData) {
  const staff = await requireStaff();
  const db = adminDb();
  const id = String(f.get("id"));
  const { data } = await db.from("leads").select("area_id").eq("id", id).single();
  if (!data || (data.area_id && !canArea(staff, data.area_id))) return;
  const areaId = String(f.get("area_id") ?? "") || null;
  if (areaId && !canArea(staff, areaId)) return;
  await db.from("leads").update({ status: String(f.get("status")), note: String(f.get("note") ?? "") || null, area_id: areaId }).eq("id", id);
  revalidatePath("/admin/anfragen");
}

export async function saveTracking(f: FormData) {
  const staff = await requireStaff();
  const areaId = String(f.get("area_id"));
  if (!canArea(staff, areaId)) throw new Error("Keine Berechtigung.");
  const keys = ["meta_pixel_id", "tiktok_pixel_id", "ga4_id", "gads_id", "gads_label"] as const;
  const tracking = Object.fromEntries(keys.map((k) => [k, String(f.get(k) ?? "").trim()]).filter(([, v]) => v));
  await adminDb().from("areas").update({ tracking }).eq("id", areaId);
  revalidatePath("/admin/tracking");
}

export async function saveArea(f: FormData) {
  await requirePerm("team");
  const id = String(f.get("id"));
  const s = (k: string) => String(f.get(k) ?? "").trim() || null;
  await adminDb().from("areas").update({
    name: s("name"), legal_entity: s("legal_entity"), tagline: s("tagline"), city: s("city"), accent: s("accent") ?? "#C9CCD1",
    logo_url: s("logo_url"), contact_email: s("contact_email"), active: f.get("active") === "on",
    ...(f.has("phone") ? {
      phone: s("phone"), address: s("address"), website_url: s("website_url"), instagram_url: s("instagram_url"), facebook_url: s("facebook_url"),
      hero_image_url: s("hero_image_url"), about: s("about"), highlights: s("highlights"), spaces: s("spaces"), opening_hours: s("opening_hours"), arrival: s("arrival"),
    } : {}),
  }).eq("id", id);
  revalidatePath("/haus/[slug]", "page");
  revalidatePath("/admin/team");
}

export async function inviteStaff(f: FormData) {
  await requirePerm("team");
  const email = String(f.get("email") ?? "").trim().toLowerCase();
  const roles = validRoles(f.getAll("roles").map(String));
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !roles.length) return;
  const db = adminDb();
  // Benutzer anlegen bzw. finden (Login später per E-Mail-Link)
  let userId: string | undefined;
  const created = await db.auth.admin.createUser({ email, email_confirm: true });
  if (created.data.user) userId = created.data.user.id;
  else {
    const { data: list } = await db.auth.admin.listUsers({ perPage: 1000 });
    userId = list.users.find((u) => u.email?.toLowerCase() === email)?.id;
  }
  if (!userId) return;
  await db.from("staff").upsert({ user_id: userId, name: String(f.get("name") ?? "") || email, roles, area_ids: f.getAll("area_ids").map(String) });
  revalidatePath("/admin/team");
}

/** Rollen und Bereiche einer Person ändern. Eigene Admin-Rolle kann man sich nicht selbst nehmen. */
export async function updateStaff(f: FormData) {
  const me = await requirePerm("team");
  const id = String(f.get("user_id"));
  let roles = validRoles(f.getAll("roles").map(String));
  if (id === me.userId && !roles.includes("admin")) roles = ["admin", ...roles];
  if (!roles.length) return;
  await adminDb().from("staff").update({
    roles, area_ids: f.getAll("area_ids").map(String), name: String(f.get("name") ?? "").trim() || null,
  }).eq("user_id", id);
  revalidatePath("/admin/team");
}

export async function removeStaff(f: FormData) {
  const me = await requirePerm("team");
  const id = String(f.get("user_id"));
  if (id === me.userId) return;
  await adminDb().from("staff").delete().eq("user_id", id);
  revalidatePath("/admin/team");
}

/** Admin setzt das Passwort einer Person (z. B. Übergangspasswort). Die Person kann es danach selbst ändern. */
export async function setStaffPassword(f: FormData) {
  await requirePerm("team");
  const id = String(f.get("user_id") ?? "");
  const pw = String(f.get("password") ?? "");
  if (!id || pw.length < 8) return;
  const { error } = await adminDb().auth.admin.updateUserById(id, { password: pw });
  if (error) console.error("[team passwort]", error.message);
  revalidatePath("/admin/team");
}
