import { NextResponse } from "next/server";
import { applePass, googleSaveUrl, loadWalletTicket } from "@/lib/wallet";
import { appleReady } from "@/lib/wallet-ready";

// Ticket ins Wallet: Apple = .pkpass-Datei, Google = Weiterleitung zum „Speichern“-Link.
// Fehlt der Zugang oder scheitert die Erstellung, geht es zurück zu den Tickets der Bestellung.
export async function GET(req: Request, { params }: { params: Promise<{ kind: string; ticketNo: string }> }) {
  const { kind, ticketNo } = await params;
  const u = new URL(req.url);
  const o = u.searchParams.get("o"), t = u.searchParams.get("t");
  if (kind !== "apple" && kind !== "google") return new Response("Unbekannt", { status: 404 });
  const tk = await loadWalletTicket(decodeURIComponent(ticketNo), o, t);
  if (!tk) return new Response("Ticket nicht gefunden oder Link ungültig.", { status: 404 });
  const back = () => NextResponse.redirect(new URL(`/bestellung/${tk.order_id}?t=${tk.access_token}&wallet=fehler`, u), 303);

  try {
    if (kind === "apple") {
      if (!appleReady()) return back();
      const buf = await applePass(tk);
      return new Response(new Uint8Array(buf), {
        headers: {
          "Content-Type": "application/vnd.apple.pkpass",
          "Content-Disposition": `attachment; filename="${tk.ticket_no}.pkpass"`,
          "Cache-Control": "no-store",
        },
      });
    }
    const url = googleSaveUrl(tk);
    return url ? NextResponse.redirect(url, 303) : back();
  } catch (e) {
    console.error(`[wallet] ${kind} fehlgeschlagen`, (e as Error).message);
    return back();
  }
}
