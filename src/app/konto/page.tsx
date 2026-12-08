import type { Metadata } from "next";
import Link from "next/link";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/supabase/server";
import { adminDb } from "@/lib/supabase/admin";
import { isConfigured } from "@/lib/data";
import { sendLoginLink } from "@/lib/login";
import { isDemo } from "@/lib/mode";
import { TicketCard } from "@/components/TicketCard";
import { WalletButtons } from "@/components/WalletButtons";
import "@/app/engage.css";
import { PrintButton } from "@/components/PrintButton";
import { SetupNotice } from "@/components/Setup";
import { friendlyError } from "@/lib/errors";
import { dateLong, eur } from "@/lib/format";
import type { TicketView } from "@/lib/orders";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Mein Konto", robots: { index: false } };

async function myCustomer() {
  const user = await currentUser();
  if (!user?.email) return null;
  const db = adminDb();
  const { data } = await db.from("customers").select("*").eq("email", user.email.toLowerCase()).maybeSingle();
  if (data && !data.user_id) await db.from("customers").update({ user_id: user.id }).eq("id", data.id);
  return { user, customer: data };
}

async function transfer(formData: FormData) {
  "use server";
  const me = await myCustomer();
  if (!me?.customer) return;
  const { error } = await adminDb().rpc("transfer_ticket", {
    p_ticket_no: String(formData.get("ticket_no")), p_new_name: String(formData.get("name") ?? ""),
    p_new_email: String(formData.get("email") ?? ""), p_customer_id: me.customer.id,
  });
  // Ergebnis über die URL zurückgeben, damit es nach dem Neuladen sichtbar ist
  revalidatePath("/konto");
  redirect(error ? `/konto?fehler=${encodeURIComponent(friendlyError(error.message))}` : `/konto?umgeschrieben=${formData.get("ticket_no")}`);
}

export default async function Account({ searchParams }: { searchParams: Promise<{ gesendet?: string; fehler?: string; umgeschrieben?: string; alle?: string }> }) {
  if (!isConfigured()) return <SetupNotice />;
  const sp = await searchParams;
  const me = await myCustomer();

  if (!me) {
    return (
      <div className="card pad stack" style={{ maxWidth: 480, margin: "0 auto" }}>
        <h1>Mein Konto</h1>
        <p className="muted">Mit der E-Mail-Adresse anmelden, mit der du bestellt hast. Du bekommst einen Login-Link, ein Passwort brauchst du nicht.</p>
        {sp.gesendet ? <div className="notice ok">Link ist unterwegs. Bitte in dein Postfach schauen.</div> : (
          <form action={sendLoginLink} className="stack">
            <input type="hidden" name="next" value="/konto" />
            {isDemo() && <div className="notice">Testversion: Anmeldung sofort ohne E-Mail. Nimm die Adresse aus deiner Testbestellung oder z. B. <b>kunde1@beispiel-mail.de</b>.</div>}
            <label className="field"><span>E-Mail</span><input type="email" name="email" required autoComplete="email" /></label>
            {sp.fehler && <div className="notice bad">Bitte eine gültige E-Mail-Adresse eingeben.</div>}
            <button className="btn pri">{isDemo() ? "Anmelden" : "Login-Link senden"}</button>
          </form>
        )}
      </div>
    );
  }

  const db = adminDb();
  const cid = me.customer?.id ?? "00000000-0000-0000-0000-000000000000";
  const [{ data: orders }, { data: tickets }, { data: vouchers }] = await Promise.all([
    db.from("orders").select("id, order_no, status, total_cents, paid_at, created_at, access_token, areas(name)").eq("customer_id", cid).order("created_at", { ascending: false }),
    db.from("tickets").select("*, events(title, slug, starts_at, doors_at, venue, city, ticket_design), ticket_categories(name), orders!inner(id, access_token, customer_id, areas(name, accent, logo_url))").eq("orders.customer_id", cid).eq("status", "valid"),
    db.from("vouchers").select("code, initial_cents, balance_cents, status, expires_at, areas(name), orders!vouchers_order_fk!inner(customer_id)").eq("orders.customer_id", cid).neq("status", "pending"),
  ]);
  type T = TicketView & { orders: { id: string; access_token: string; areas: { name: string; accent: string; logo_url: string | null } } };
  const all = ((tickets ?? []) as T[]).sort((a, b) => a.events.starts_at.localeCompare(b.events.starts_at) || a.ticket_no.localeCompare(b.ticket_no));
  const now = Date.now() - 6 * 3600e3;
  const upcoming = all.filter((t) => new Date(t.events.starts_at).getTime() >= now);
  const shown = sp.alle ? all : upcoming;

  return (
    <div className="stack lg">
      <div className="row between noprint">
        <div><h1>Mein Konto</h1><p className="muted">{me.user.email}</p></div>
        <div className="row">
          <PrintButton label="Tickets drucken" />
          <form action="/auth/logout" method="post"><button className="btn ghost">Abmelden</button></form>
        </div>
      </div>
      {sp.umgeschrieben && <div className="notice ok noprint">Ticket {sp.umgeschrieben} wurde umgeschrieben. Der QR-Code bleibt gleich, am Einlass wird der neue Name angezeigt.</div>}
      {sp.fehler && <div className="notice bad noprint">{sp.fehler}</div>}

      <section className="stack">
        <div className="row between noprint"><h2>Meine Tickets</h2>{all.length > upcoming.length && <Link href={sp.alle ? "/konto" : "/konto?alle=1"} className="btn sm ghost">{sp.alle ? "Nur kommende" : "Auch vergangene zeigen"}</Link>}</div>
        {shown.length === 0 && <p className="muted">Keine kommenden Tickets. <Link href="/">Veranstaltungen ansehen</Link></p>}
        <div className="tickets">
          {await Promise.all(shown.map((t) => {
            const canTransfer = !t.checked_in_at && new Date(t.events.doors_at ?? t.events.starts_at).getTime() > Date.now();
            return TicketCard({
              t, areaName: t.orders.areas.name, logo: t.orders.areas.logo_url, accent: t.orders.areas.accent,
              actions: <>{t.status === "valid" && <WalletButtons ticketNo={t.ticket_no} orderId={t.orders.id} token={t.orders.access_token} />}{canTransfer ? (
                <details className="noprint" style={{ width: "100%" }}>
                  <summary className="btn sm ghost" style={{ listStyle: "none" }}>Auf andere Person umschreiben</summary>
                  <form action={transfer} className="stack" style={{ marginTop: 10 }}>
                    <input type="hidden" name="ticket_no" value={t.ticket_no} />
                    <label className="field"><span>Neuer Name</span><input name="name" required minLength={3} /></label>
                    <label className="field"><span>E-Mail der Person (optional)</span><input name="email" type="email" /></label>
                    <button className="btn sm pri">Umschreiben</button>
                  </form>
                </details>
              ) : null}</>,
            });
          }))}
        </div>
      </section>

      {(vouchers ?? []).length > 0 && (
        <section className="stack noprint">
          <h2>Gutscheine</h2>
          <div className="tbl-wrap"><table><thead><tr><th>Code</th><th>Veranstalter</th><th className="r">Wert</th><th className="r">Restguthaben</th><th>Gültig bis</th></tr></thead>
            <tbody>{(vouchers as unknown as { code: string; initial_cents: number; balance_cents: number; status: string; expires_at: string | null; areas: { name: string } }[]).map((v) => (
              <tr key={v.code}><td className="mono tt">{v.code}</td><td>{v.areas.name}</td><td className="r num">{eur(v.initial_cents)}</td><td className="r num">{eur(v.balance_cents)}</td><td>{v.expires_at ? dateLong(v.expires_at) : "–"}</td></tr>
            ))}</tbody></table></div>
        </section>
      )}

      <section className="stack noprint">
        <h2>Bestellungen</h2>
        {(orders ?? []).length === 0 ? <p className="muted">Noch keine Bestellungen mit dieser E-Mail-Adresse.</p> : (
          <div className="tbl-wrap"><table><thead><tr><th>Nummer</th><th>Datum</th><th>Veranstalter</th><th className="r">Betrag</th><th>Status</th><th></th></tr></thead>
            <tbody>{(orders as unknown as { id: string; order_no: string; status: string; total_cents: number; created_at: string; access_token: string; areas: { name: string } }[]).map((o) => (
              <tr key={o.id}><td className="mono tt">{o.order_no}</td><td>{dateLong(o.created_at)}</td><td>{o.areas.name}</td><td className="r num">{eur(o.total_cents)}</td>
                <td>{o.status === "paid" ? <span className="chip ok">bezahlt</span> : <span className="chip">{o.status}</span>}</td>
                <td>{o.status === "paid" && <Link href={`/bestellung/${o.id}?t=${o.access_token}`}>Ansehen</Link>}</td></tr>
            ))}</tbody></table></div>
        )}
      </section>
    </div>
  );
}
