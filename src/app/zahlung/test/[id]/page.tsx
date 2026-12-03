import { notFound, redirect } from "next/navigation";
import { adminDb } from "@/lib/supabase/admin";
import { isTestMode } from "@/lib/payments";
import { checkoutSiblings, finalizeAndNotify, releaseCheckout } from "@/lib/orders";
import { eur } from "@/lib/format";

export const dynamic = "force-dynamic";

const METHODS = ["PayPal", "Kreditkarte", "Klarna", "Apple Pay", "Google Pay", "SEPA-Lastschrift"];

// Simulierte Zahlungsseite. Existiert nur, solange PAYMENT_PROVIDER=test gesetzt ist.
export default async function TestPayment({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ t?: string }> }) {
  if (!isTestMode()) notFound();
  const { id } = await params; const { t } = await searchParams;
  const { data: o } = await adminDb().from("orders").select("id, order_no, total_cents, status, access_token, areas(name)").eq("id", id).maybeSingle();
  if (!o || o.access_token !== t) notFound();
  if (o.status === "paid") redirect(`/bestellung/${o.id}?t=${t}`);
  const sib = (await checkoutSiblings(id)).filter((x) => x.status === "pending");
  const total = o.total_cents + sib.reduce((s, x) => s + x.total_cents, 0);

  async function pay(formData: FormData) {
    "use server";
    if (!isTestMode()) return;
    const { data } = await adminDb().from("orders").select("access_token").eq("id", id).single();
    if (data?.access_token !== t) return;
    await finalizeAndNotify(id, "test", String(formData.get("method") || "PayPal"), `TEST-${Date.now()}`);
    redirect(`/bestellung/${id}?t=${t}&bezahlt=1`);
  }
  async function cancel() {
    "use server";
    const { data } = await adminDb().from("orders").select("access_token").eq("id", id).single();
    if (data?.access_token !== t) return;
    await releaseCheckout(id, "cancelled");
    redirect("/");
  }

  return (
    <div className="card pad stack" style={{ maxWidth: 480, margin: "0 auto" }}>
      <span className="chip warn" style={{ alignSelf: "flex-start" }}>Testzahlung</span>
      <h2>{eur(total)} an {sib.length ? "Bremer Tor Tickets" : (o.areas as unknown as { name: string }).name}</h2>
      <p className="muted">Bestellung {o.order_no}{sib.length ? ` und ${sib.length} weitere aus demselben Einkauf` : ""}. Hier erscheint später die Seite des Zahlungsanbieters. Im Testmodus wird nichts abgebucht.</p>
      <form action={pay} className="stack">
        <label className="field"><span>Zahlart</span><select name="method">{METHODS.map((m) => <option key={m}>{m}</option>)}</select></label>
        <button className="btn pri block">Zahlung bestätigen (Test)</button>
      </form>
      <form action={cancel}><button className="btn ghost block">Abbrechen</button></form>
    </div>
  );
}
