import { NextResponse } from "next/server";
import { userDb } from "@/lib/supabase/server";

// Rücksprung aus dem Login-Link (Magic Link) für Kundschaft und Mitarbeitende
export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const next = url.searchParams.get("next") || "/konto";
  const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : "/konto";
  if (code) {
    const db = await userDb();
    await db.auth.exchangeCodeForSession(code);
  }
  return NextResponse.redirect(new URL(safeNext, url.origin));
}
