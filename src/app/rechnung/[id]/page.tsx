import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { InvoiceView } from "@/components/InvoiceView";
import { PrintButton } from "@/components/PrintButton";
import { loadInvoice } from "./access";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Rechnung", robots: { index: false }, referrer: "no-referrer" };

export default async function InvoicePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ t?: string }> }) {
  const { id } = await params; const { t } = await searchParams;
  const inv = await loadInvoice(id, t);
  if (!inv) notFound();
  return (
    <div className="stack lg">
      <div className="row noprint">
        <PrintButton />
        {inv.data.buyer.company && <a className="btn" href={`/rechnung/${id}/xml${t ? `?t=${t}` : ""}`}>E-Rechnung (XML)</a>}
      </div>
      <InvoiceView inv={inv} />
    </div>
  );
}
