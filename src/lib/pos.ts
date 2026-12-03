import "server-only";
import { adminDb } from "./supabase/admin";

export type ShiftSummary = {
  opening_cash_cents: number; bar_cents: number; karte_cents: number; online_cents: number; total_cents: number;
  sales: number; refunds: number; refund_cents: number; tickets: number; expected_cash_cents: number;
};
export type ShiftRow = {
  id: string; area_id: string; register_name: string; opened_by: string; opened_at: string; opening_cash_cents: number;
  closed_at: string | null; closed_by: string | null; counted_cash_cents: number | null; expected_cash_cents: number | null; note: string | null;
};

export async function shiftSummary(id: string) {
  const { data } = await adminDb().rpc("pos_shift_summary", { p_shift: id });
  return data as ShiftSummary;
}

/** Namen der Mitarbeitenden für Berichte */
export async function staffNames(ids: string[]) {
  if (!ids.length) return new Map<string, string>();
  const { data } = await adminDb().from("staff").select("user_id, name").in("user_id", [...new Set(ids)]);
  return new Map(((data ?? []) as { user_id: string; name: string | null }[]).map((s) => [s.user_id, s.name ?? "?"]));
}
