import { NextResponse } from "next/server";
import { appleReady, applePass, googleReady, googleSaveUrl, loadWalletTicket } from "@/lib/wallet";

// Ticket ins Wallet: Apple = .pkpass-Datei, Google = Weiterleitung zum „Speichern“-Link.
// Ohne Zertifikate (Testversion) geht es zur Vorschau-Seite /wallet/<Ticketnummer>.
export async function GET(req: Request, { params }: { params: Promise<{ kind: string; ticketNo: string }> }) {
  const { kind, ticketNo } = await params;
  const u = new URL(req.url);
  const o = u.searchParams.get("o"), t = u.searchParams.get("t");
  if (kind !== "apple" && kind !== "google") return new Response("Unbekannt", { status: 404 });
  const tk = await loadWalletTicket(decodeURIComponent(ticketNo), o, t);
  if (!tk) return new Response("Ticket nicht gefunden oder Link ungültig.", { status: 404 });
  const preview = () => NextResponse.redirect(new URL(`/wallet/${encodeURIComponent(tk.ticket_no)}?o=${o}&t=${t}&typ=${kind}`, u), 303);

  if (kind === "apple") {
    if (!appleReady()) return preview();
    try {
      const buf = await applePass(tk);
      return new Response(new Uint8Array(buf), {
        headers: {
          "Content-Type": "application/vnd.apple.pkpass",
          "Content-Disposition": `attachment; filename="${tk.ticket_no}.pkpass"`,
          "Cache-Control": "no-store",
        },
      });
    } catch (e) {
      console.error("[wallet] Apple-Pass fehlgeschlagen", (e as Error).message);
      return preview();
    }
  }
  if (!googleReady()) return preview();
  const url = googleSaveUrl(tk);
  return url ? NextResponse.redirect(url, 303) : preview();
}
