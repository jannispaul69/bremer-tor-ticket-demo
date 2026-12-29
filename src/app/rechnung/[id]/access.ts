import "server-only";
import { adminDb } from "@/lib/supabase/admin";
import { can, canArea, getStaff } from "@/lib/staff";
import type { InvoiceRow } from "@/lib/invoices";

/** Zugriff mit dem geheimen Bestell-Link (t) oder als Mitarbeitende mit Recht auf Bestellungen im Haus. */
export async function loadInvoice(id: string, token: string | null | undefined): Promise<InvoiceRow | null> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  const { data } = await adminDb().from("invoices").select("*, orders(access_token)").eq("id", id).maybeSingle();
  if (!data) return null;
  const { orders, ...inv } = data as InvoiceRow & { orders: { access_token: string } };
  if (token && token === orders.access_token) return inv;
  const staff = await getStaff();
  return staff && can(staff, "orders") && canArea(staff, inv.area_id) ? inv : null;
}
