import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { adminDb } from "@/lib/supabase/admin";
import { VoucherCard } from "@/components/VoucherCard";
import { PrintButton } from "@/components/PrintButton";
import { dateLong, eur } from "@/lib/format";
import { HOUSE_NAMES } from "@/lib/voucherDesigns";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Gutschein", robots: { index: false } };

/** Gutschein ansehen und drucken. Zugriff nur über den geheimen Link der Bestellung. */
export default async function VoucherPage({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ o?: string; t?: string }> }) {
  const { code } = await params; const { o, t } = await searchParams;
  if (!o || !t || !/^[0-9a-f-]{36}$/.test(o)) notFound();
  const db = adminDb();
  const { data: order } = await db.from("orders").select("id, access_token, status").eq("id", o).maybeSingle();
  if (!order || order.access_token !== t || order.status !== "paid") notFound();
  const { data: v } = await db.from("vouchers").select("code, initial_cents, balance_cents, status, recipient_name, message, expires_at, design").eq("order_id", o).eq("code", code.toUpperCase()).maybeSingle();
  if (!v) notFound();
  return (
    <div className="vp stack lg">
      <div className="row between noprint">
        <Link href={`/bestellung/${o}?t=${t}`} className="btn ghost">Zur Bestellung</Link>
        <PrintButton label="Drucken oder als PDF speichern" />
      </div>
      <VoucherCard design={v.design} cents={v.initial_cents} name={v.recipient_name} message={v.message} code={v.code} expires={v.expires_at ? `gültig bis ${dateLong(v.expires_at)}` : undefined} />
      <div className="vp-info">
        <div><div className="label">So einlösen</div><p>Code online im Ticketshop beim Bestellen eingeben oder an der Kasse vor Ort nennen.</p></div>
        <div><div className="label">Gültig in</div><p>{HOUSE_NAMES.join(", ")}</p></div>
        <div><div className="label">Restguthaben</div><p className="num">{eur(v.balance_cents)}{v.status === "used" ? " (eingelöst)" : ""}</p></div>
      </div>
    </div>
  );
}
