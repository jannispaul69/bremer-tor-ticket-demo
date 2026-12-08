"use server";
import { redirect } from "next/navigation";
import { adminDb } from "@/lib/supabase/admin";
import { getDrinkVoucher } from "@/lib/drinks";
import { canArea, getStaff } from "@/lib/staff";

/** Freigetränk einlösen: nur Personal (eingeloggt mit Zugriff aufs Haus) oder mit der PIN des Hauses. */
export async function redeemDrink(f: FormData) {
  const token = String(f.get("token") ?? "");
  const v = await getDrinkVoucher(token);
  if (!v) redirect("/freigetraenk/ungueltig");
  const back = (r: string) => redirect(`/freigetraenk/${token}?r=${r}`);
  if (v.redeemed_at) back("schon");
  const staff = await getStaff();
  const staffOk = !!staff && canArea(staff, v.area_id);
  const db = adminDb();
  if (!staffOk) {
    if (v.pin_locked_until && new Date(v.pin_locked_until) > new Date()) back("gesperrt");
    if (!v.areas.drink_pin) back("nurpersonal");
    const pin = String(f.get("pin") ?? "").replace(/\D/g, "");
    if (pin !== v.areas.drink_pin) {
      const fails = v.pin_fails + 1;
      await db.from("drink_vouchers").update(fails >= 5
        ? { pin_fails: 0, pin_locked_until: new Date(Date.now() + 15 * 60e3).toISOString() }
        : { pin_fails: fails }).eq("id", v.id);
      back(fails >= 5 ? "gesperrt" : "pin");
    }
  }
  const { data } = await db.rpc("redeem_drink", { p_token: token, p_by: staffOk ? (staff!.name || staff!.email) : "PIN" });
  back(((data ?? {}) as { result?: string }).result ?? "fehler");
}
