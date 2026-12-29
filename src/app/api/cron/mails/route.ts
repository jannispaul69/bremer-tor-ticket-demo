import { NextResponse } from "next/server";
import { continueCampaigns } from "@/lib/newsletter";
import { retryFailedConfirmations } from "@/lib/orders";

// Alle 10 Minuten (vercel.json): gescheiterte Bestellmails erneut senden, dann laufende Newsletter gestaffelt fortsetzen.
// Die Laufzeit bleibt unter dem Abstand der Läufe, damit sich zwei Läufe nicht überschneiden (Doppelversand).
export const maxDuration = 300;
export async function GET(req: Request) {
  if (!process.env.CRON_SECRET || req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const orders = await retryFailedConfirmations().catch((e) => { console.error("[mail] Wiederholung", e); return 0; });
  const newsletter = await continueCampaigns(200_000);
  return NextResponse.json({ orders, newsletter });
}
