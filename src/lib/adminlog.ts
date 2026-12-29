import "server-only";
import { adminDb } from "./supabase/admin";
import type { StaffCtx } from "./staff";

export type LogEntry = { area_id?: string | null; order_id?: string | null; customer_id?: string | null; action: string; detail?: string | null };

/** Änderung in der Verwaltung im Verlauf festhalten (wer, wann, was). Fehler beim Schreiben brechen die Aktion nicht ab. */
export async function logAdmin(staff: StaffCtx, e: LogEntry) {
  const { error } = await adminDb().from("admin_log").insert({
    area_id: e.area_id ?? null, order_id: e.order_id ?? null, customer_id: e.customer_id ?? null,
    action: e.action, detail: e.detail ?? null, by_user: staff.userId, by_name: staff.name ?? staff.email,
  });
  if (error) console.error("[admin_log]", error.message);
}

export const LOG_LABEL: Record<string, string> = {
  note: "Notiz geändert", resend: "Bestätigung gesendet", refund: "Erstattung erfasst", cancel: "Bestellung storniert",
  paid: "Als bezahlt markiert", payment_issue: "Zahlung prüfen", ticket_cancel: "Ticket storniert", ticket_restore: "Ticket wieder gültig", ticket_rename: "Ticket umgeschrieben",
  checkin_undo: "Einlass zurückgesetzt", customer_edit: "Kundendaten geändert", customer_note: "Kundennotiz geändert",
  customer_anonymize: "Kundendaten anonymisiert", billing: "Rechnungsanschrift geändert", order_customer: "Kunde der Bestellung geändert",
};

/** Bereichsleitungen dürfen nur Kundschaft bearbeiten, die in einem ihrer Bereiche bestellt hat. */
export async function customerAccess(staff: StaffCtx, customerId: string) {
  if (staff.areaIds === null) return true;
  const { count } = await adminDb().from("orders").select("id", { count: "exact", head: true }).eq("customer_id", customerId).in("area_id", staff.areaIds);
  return (count ?? 0) > 0;
}

