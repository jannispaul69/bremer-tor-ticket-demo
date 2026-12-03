"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { adminDb } from "@/lib/supabase/admin";
import { requirePerm, requireStaff } from "@/lib/staff";
import { customerAccess, logAdmin } from "@/lib/adminlog";

type C = { id: string; email: string; first_name: string | null; last_name: string | null; phone: string | null; zip: string | null; city: string | null; marketing_optin: boolean; note: string | null; tags: string[] };

async function guard(id: string, adminOnly = false) {
  const staff = adminOnly ? await requireStaff(["admin"]) : await requirePerm("customers.edit");
  const { data } = await adminDb().from("customers").select("id, email, first_name, last_name, phone, zip, city, marketing_optin, note, tags").eq("id", id).maybeSingle();
  if (!data || !(await customerAccess(staff, id))) throw new Error("Keine Berechtigung.");
  return { staff, c: data as C };
}

const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const done = (id: string, q: string) => {
  revalidatePath(`/admin/kunden/${id}`);
  revalidatePath("/admin/kunden");
  redirect(`/admin/kunden/${id}?${q}`);
};

const FIELDS: [keyof C, string][] = [["first_name", "Vorname"], ["last_name", "Nachname"], ["email", "E-Mail"], ["phone", "Telefon"], ["zip", "PLZ"], ["city", "Ort"]];

export async function saveCustomer(f: FormData) {
  const { staff, c } = await guard(s(f, "id"));
  const email = s(f, "email").toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) done(c.id, "fehler=" + encodeURIComponent("Bitte eine gültige E-Mail-Adresse eingeben."));
  const db = adminDb();
  if (email !== c.email.toLowerCase()) {
    const { data: other } = await db.from("customers").select("id").ilike("email", email).neq("id", c.id).maybeSingle();
    if (other) done(c.id, "fehler=" + encodeURIComponent("Diese E-Mail gehört schon zu einem anderen Kundenkonto.") + "&anderer=" + other.id);
  }
  const optin = f.get("marketing_optin") === "on";
  const next = {
    email, first_name: s(f, "first_name") || null, last_name: s(f, "last_name") || null, phone: s(f, "phone") || null,
    zip: s(f, "zip") || null, city: s(f, "city") || null, marketing_optin: optin,
    tags: [...new Set(s(f, "tags").split(",").map((t) => t.trim()).filter(Boolean))].slice(0, 20),
  };
  const changed = FIELDS.filter(([k]) => (c[k] ?? null) !== (next[k as keyof typeof next] ?? null)).map(([, l]) => l);
  if (c.marketing_optin !== optin) changed.push(optin ? "Newsletter an" : "Newsletter aus");
  if (c.tags.join(",") !== next.tags.join(",")) changed.push("Merkmale");
  await db.from("customers").update({ ...next, updated_at: new Date().toISOString(), ...(optin && !c.marketing_optin ? { optin_at: new Date().toISOString() } : {}), ...(!optin ? { optin_at: null } : {}) }).eq("id", c.id);
  if (changed.length) await logAdmin(staff, { customer_id: c.id, action: "customer_edit", detail: changed.join(", ") });
  done(c.id, "ok=gespeichert");
}

export async function saveCustomerNote(f: FormData) {
  const { staff, c } = await guard(s(f, "id"));
  const note = s(f, "note").slice(0, 4000) || null;
  await adminDb().from("customers").update({ note, updated_at: new Date().toISOString() }).eq("id", c.id);
  await logAdmin(staff, { customer_id: c.id, action: "customer_note", detail: note ? note.slice(0, 140) : "Notiz gelöscht" });
  done(c.id, "ok=notiz");
}

/** DSGVO-Löschung: persönliche Daten entfernen, Bestellungen und Umsätze bleiben für die Buchhaltung erhalten. Nur Admin. */
export async function anonymizeCustomer(f: FormData) {
  const { staff, c } = await guard(s(f, "id"), true);
  if (s(f, "confirm").toUpperCase() !== "LÖSCHEN") done(c.id, "fehler=" + encodeURIComponent("Zum Anonymisieren bitte LÖSCHEN eintippen."));
  const db = adminDb();
  await db.from("customers").update({
    email: `geloescht-${c.id.slice(0, 8)}@anonym.invalid`, first_name: null, last_name: "Anonymisiert", phone: null, zip: null, city: null,
    marketing_optin: false, optin_at: null, note: null, tags: [], user_id: null, updated_at: new Date().toISOString(),
  }).eq("id", c.id);
  const { data: orders } = await db.from("orders").select("id").eq("customer_id", c.id);
  const ids = (orders ?? []).map((o) => o.id);
  if (ids.length) await db.from("tickets").update({ holder_name: "Anonymisiert" }).in("order_id", ids);
  await logAdmin(staff, { customer_id: c.id, action: "customer_anonymize" });
  done(c.id, "ok=anonymisiert");
}
