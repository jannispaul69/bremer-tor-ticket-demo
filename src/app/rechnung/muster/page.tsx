import { notFound } from "next/navigation";
import { InvoiceView } from "@/components/InvoiceView";
import { PrintButton } from "@/components/PrintButton";
import { legalEntities, sampleInvoice } from "@/lib/invoices";
import { requirePerm } from "@/lib/staff";

export const metadata = { title: "Musterrechnung", robots: { index: false } };

export default async function Muster({ searchParams }: { searchParams: Promise<{ firma?: string }> }) {
  await requirePerm("team");
  const { firma } = await searchParams;
  const e = (await legalEntities()).find((x) => x.id === firma);
  if (!e) notFound();
  return <div className="stack lg"><div className="row noprint"><PrintButton /><span className="dim">Muster mit erfundenen Positionen, wird nicht gespeichert.</span></div><InvoiceView inv={sampleInvoice(e)} /></div>;
}
