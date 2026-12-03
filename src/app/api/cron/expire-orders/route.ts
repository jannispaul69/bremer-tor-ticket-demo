import { NextResponse } from "next/server";
import { adminDb } from "@/lib/supabase/admin";
import { processWaitlist } from "@/lib/waitlist";

// Gibt nicht bezahlte Reservierungen frei (Gutscheinguthaben zurück). Vercel Cron ruft das mit CRON_SECRET auf.
export async function GET(req: Request) {
  if (!process.env.CRON_SECRET || req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const { data, error } = await adminDb().rpc("expire_orders");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  // Freigewordene Plätze an die Warteliste geben
  const waitlist = await processWaitlist(null);
  return NextResponse.json({ released: data, waitlist });
}
