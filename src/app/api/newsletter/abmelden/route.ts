import { NextResponse } from "next/server";
import { unsubscribe } from "@/lib/newsletter";

// One-Click-Abmeldung aus dem Mailprogramm (List-Unsubscribe-Post, RFC 8058). GET führt zur Seite mit Bestätigungs-Button.
export async function POST(req: Request) {
  const t = new URL(req.url).searchParams.get("t") ?? "";
  const r = await unsubscribe(t);
  return r ? new NextResponse("Abgemeldet", { status: 200 }) : new NextResponse("Unbekannt", { status: 404 });
}
export async function GET(req: Request) {
  const u = new URL(req.url);
  return NextResponse.redirect(new URL(`/newsletter/abmelden?t=${encodeURIComponent(u.searchParams.get("t") ?? "")}`, u), 303);
}
