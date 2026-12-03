import { NextResponse } from "next/server";
import { sendDueReminders } from "@/lib/reminders";

// Erinnerungsmails vor der Veranstaltung. Vercel Cron ruft das täglich mit CRON_SECRET auf (siehe vercel.json).
export const maxDuration = 300;
export async function GET(req: Request) {
  if (!process.env.CRON_SECRET || req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    return NextResponse.json({ sent: await sendDueReminders() });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
