import { loadInvoice } from "../access";
import { invoiceXml } from "@/lib/einvoice";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const inv = await loadInvoice((await params).id, new URL(req.url).searchParams.get("t"));
  // Nur für Rechnungen an Unternehmen: Bei Privatkunden fehlt die Anschrift, die das Format verlangt
  if (!inv || !inv.data.buyer.company) return new Response("Nicht gefunden", { status: 404 });
  return new Response(invoiceXml(inv), {
    headers: { "Content-Type": "application/xml; charset=utf-8", "Content-Disposition": `attachment; filename="${inv.invoice_no}.xml"`, "Cache-Control": "private, no-store" },
  });
}
