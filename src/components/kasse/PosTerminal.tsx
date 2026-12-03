"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import QRCode from "qrcode";
import { Drawer } from "vaul";
import {
  Banknote, Check, ChevronDown, CreditCard, LogOut, Minus, Plus, Printer, QrCode, Receipt, ScanLine, Settings, Smartphone, Trash2, X,
} from "lucide-react";
import { cancelPending, cancelPendingForm, closeShift, confirmCard, refundSale, saleStatus, sell, type SaleResult } from "@/app/kasse/actions";

export type PosData = {
  shift: { id: string; register: string; area: string; accent: string; opened_at: string };
  events: { id: string; title: string; starts_at: string }[];
  event: { id: string; title: string; starts_at: string; venue: string | null } | null;
  cats: { id: string; name: string; price_cents: number; available: number }[];
  addons: { id: string; name: string; price_cents: number }[];
  summary: { opening_cash_cents: number; bar_cents: number; karte_cents: number; online_cents: number; total_cents: number; sales: number; refunds: number; tickets: number; expected_cash_cents: number };
  recent: { id: string; order_no: string; total_cents: number; method: string | null; status: string; created_at: string; token: string; tickets: number }[];
  who: string; canRefund: boolean; canScan: boolean; canAdmin: boolean; testMode: boolean; terminal: string;
};

const eur = (c: number) => (c / 100).toLocaleString("de-DE", { style: "currency", currency: "EUR" });
const hm = (iso: string) => new Date(iso).toLocaleTimeString("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" });
const dm = (iso: string) => new Date(iso).toLocaleDateString("de-DE", { timeZone: "Europe/Berlin", weekday: "short", day: "2-digit", month: "2-digit" });
const METHOD: Record<string, string> = { bar: "Bar", karte: "Karte" };

type Flow =
  | { step: "bar" }
  | { step: "busy"; label: string }
  | { step: "card"; r: Extract<SaleResult, { ok: true }> }
  | { step: "online"; r: Extract<SaleResult, { ok: true }> }
  | { step: "done"; r: Extract<SaleResult, { ok: true }>; method: string };

export function PosTerminal({ d }: { d: PosData }) {
  const router = useRouter();
  const [qty, setQty] = useState<Record<string, number>>({});
  const [email, setEmail] = useState("");
  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");
  const [code, setCode] = useState("");
  const [checkIn, setCheckIn] = useState(true);
  const [flow, setFlow] = useState<Flow | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [, start] = useTransition();

  const lines = useMemo(() => [
    ...d.cats.filter((c) => qty[c.id]).map((c) => ({ key: c.id, name: c.name, price: c.price_cents, n: qty[c.id], kind: "ticket" as const })),
    ...d.addons.filter((a) => qty[a.id]).map((a) => ({ key: a.id, name: a.name, price: a.price_cents, n: qty[a.id], kind: "addon" as const })),
  ], [qty, d.cats, d.addons]);
  const total = lines.reduce((s, l) => s + l.price * l.n, 0);
  const count = lines.reduce((s, l) => s + l.n, 0);
  const tickets = lines.filter((l) => l.kind === "ticket").reduce((s, l) => s + l.n, 0);

  const add = (id: string, delta: number, max = 999) => setQty((q) => {
    const n = Math.max(0, Math.min(max, (q[id] ?? 0) + delta));
    const next = { ...q, [id]: n };
    if (!n) delete next[id];
    return next;
  });
  const reset = () => { setQty({}); setEmail(""); setFirst(""); setLast(""); setCode(""); setFlow(null); setErr(null); setCartOpen(false); router.refresh(); };

  async function pay(method: "bar" | "karte" | "online", cashGivenCents?: number) {
    if (!d.event || !lines.length) return;
    setErr(null);
    setCartOpen(false);
    setFlow({ step: "busy", label: method === "bar" ? "Tickets werden ausgestellt …" : method === "karte" ? "Terminal wird vorbereitet …" : "Zahlungslink wird erstellt …" });
    const r = await sell({
      shiftId: d.shift.id, eventId: d.event.id, method, cashGivenCents, checkIn, discountCode: code || undefined,
      email: email || undefined, firstName: first || undefined, lastName: last || undefined,
      items: lines.map((l) => l.kind === "ticket"
        ? { type: "ticket" as const, category_id: l.key, quantity: l.n }
        : { type: "addon" as const, addon_id: l.key, event_id: d.event!.id, quantity: l.n }),
    });
    if (!r.ok) { setFlow(null); setErr(r.error); return; }
    setCartOpen(false);
    if (r.status === "paid") setFlow({ step: "done", r, method });
    else if (method === "karte") setFlow({ step: "card", r });
    else setFlow({ step: "online", r });
  }

  // Online-Zahlung: Status abfragen, bis der Gast bezahlt hat
  useEffect(() => {
    if (flow?.step !== "online" || !d.event) return;
    const id = flow.r.orderId, ev = d.event.id;
    const t = setInterval(async () => {
      const s = await saleStatus(id, ev, checkIn).catch(() => null);
      if (s?.ok && s.status === "paid") { clearInterval(t); setFlow({ step: "done", r: { ...flow.r, ...s, orderNo: flow.r.orderNo }, method: "online" }); }
      if (s?.ok && (s.status === "cancelled" || s.status === "expired")) { clearInterval(t); setFlow(null); setErr("Die Online-Zahlung wurde abgebrochen."); }
    }, 2500);
    return () => clearInterval(t);
  }, [flow, d.event, checkIn]);

  const cart = (
    <div className="pos-cart-inner">
      <div className="row between"><h3>Verkauf</h3>{lines.length > 0 && <button className="btn sm ghost" onClick={() => setQty({})}><Trash2 size={15} />Leeren</button>}</div>
      {lines.length === 0 ? <p className="dim pos-empty">Tickets antippen, um sie hinzuzufügen.</p> : (
        <ul className="pos-lines">
          {lines.map((l) => (
            <li key={l.key}>
              <span className="grow"><b>{l.name}</b><span className="dim num">{eur(l.price)}</span></span>
              <span className="stepper">
                <button aria-label="weniger" onClick={() => add(l.key, -1)}><Minus size={16} /></button>
                <b className="num">{l.n}</b>
                <button aria-label="mehr" onClick={() => add(l.key, 1)}><Plus size={16} /></button>
              </span>
              <span className="num pos-line-sum">{eur(l.price * l.n)}</span>
            </li>
          ))}
        </ul>
      )}
      <details className="pos-more">
        <summary>Name, E-Mail, Rabattcode <ChevronDown size={15} /></summary>
        <div className="stack" style={{ gap: 8, paddingTop: 8 }}>
          <div className="grid2">
            <label className="field"><span>Vorname</span><input value={first} onChange={(e) => setFirst(e.target.value)} autoComplete="off" /></label>
            <label className="field"><span>Nachname</span><input value={last} onChange={(e) => setLast(e.target.value)} autoComplete="off" /></label>
          </div>
          <label className="field"><span>E-Mail (Tickets per Mail, optional)</span><input type="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" /></label>
          <label className="field"><span>Rabattcode</span><input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} autoComplete="off" /></label>
        </div>
      </details>
      <label className="check pos-checkin"><input type="checkbox" checked={checkIn} onChange={(e) => setCheckIn(e.target.checked)} /> Gast gleich einlassen (Tickets entwerten)</label>
      <div className="pos-total"><span>Summe{count ? ` · ${count} Artikel` : ""}</span><b className="num">{eur(total)}</b></div>
      {err && <div className="notice bad">{err}</div>}
      <div className="pos-pay">
        <button className="btn pri" disabled={!lines.length} onClick={() => { setCartOpen(false); setFlow({ step: "bar" }); }}><Banknote size={20} />Bar</button>
        <button className="btn" disabled={!lines.length} onClick={() => pay("karte")}><CreditCard size={20} />Karte</button>
        <button className="btn" disabled={!lines.length} onClick={() => pay("online")}><Smartphone size={20} />Online</button>
      </div>
    </div>
  );

  return (
    <div className="pos" style={{ ["--accent-area" as string]: d.shift.accent }}>
      <header className="pos-head">
        <div className="pos-id"><i className="dot" style={{ background: d.shift.accent }} /><span><b>{d.shift.area}</b><small>{d.shift.register} · {d.who}</small></span></div>
        <select className="pos-event" value={d.event?.id ?? ""} onChange={(e) => router.push(`/kasse?event=${e.target.value}`)} aria-label="Veranstaltung">
          {d.events.length === 0 && <option value="">Keine Veranstaltung</option>}
          {d.events.map((e) => <option key={e.id} value={e.id}>{e.title} · {dm(e.starts_at)} {hm(e.starts_at)}</option>)}
        </select>
        <ShiftMenu d={d} />
      </header>

      {d.testMode && <div className="pos-test">Testversion: Karte und Online werden nur simuliert, es fließt kein Geld.</div>}

      <div className="pos-body">
        <section className="pos-products">
          {!d.event ? <p className="muted">Für dieses Haus steht in den nächsten Wochen keine Veranstaltung im Verkauf.</p> : (
            <>
              <div className="label">Tickets · {d.event.title}</div>
              <div className="pos-tiles">
                {d.cats.map((c) => {
                  const n = qty[c.id] ?? 0, left = c.available - n;
                  return (
                    <button key={c.id} className={`pos-tile ${n ? "on" : ""}`} disabled={left <= 0 && !n} onClick={() => add(c.id, 1, c.available)}>
                      {n > 0 && <span className="pos-badge">{n}</span>}
                      <b>{c.name}</b>
                      <span className="num pos-price">{eur(c.price_cents)}</span>
                      <small className={left <= 10 ? "warn" : "dim"}>{c.available <= 0 ? "ausverkauft" : `noch ${left}`}</small>
                    </button>
                  );
                })}
              </div>
              {d.addons.length > 0 && <>
                <div className="label" style={{ marginTop: 18 }}>Extras</div>
                <div className="pos-tiles small">
                  {d.addons.map((a) => {
                    const n = qty[a.id] ?? 0;
                    return (
                      <button key={a.id} className={`pos-tile ${n ? "on" : ""}`} onClick={() => add(a.id, 1)}>
                        {n > 0 && <span className="pos-badge">{n}</span>}
                        <b>{a.name}</b><span className="num pos-price">{eur(a.price_cents)}</span>
                      </button>
                    );
                  })}
                </div>
              </>}
            </>
          )}
        </section>
        <aside className="pos-cart">{cart}</aside>
      </div>

      {/* Handy: Summe unten, Warenkorb fährt von unten hoch */}
      <Drawer.Root open={cartOpen} onOpenChange={setCartOpen}>
        <div className="pos-bar">
          <span><small>{tickets} Tickets{count > tickets ? ` + ${count - tickets} Extras` : ""}</small><b className="num">{eur(total)}</b></span>
          <Drawer.Trigger className="btn pri" disabled={!lines.length}>Kassieren</Drawer.Trigger>
        </div>
        <Drawer.Portal>
          <Drawer.Overlay className="sheet-overlay" />
          <Drawer.Content className="sheet pos-sheet" aria-describedby={undefined}>
            <div className="sheet-handle" />
            <Drawer.Title className="sr-only">Verkauf</Drawer.Title>
            {cart}
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>

      {flow && createPortal(
        <div className="pos-modal" role="dialog" aria-modal="true">
          <div className="pos-modal-card">
            {flow.step === "busy" && <div className="pos-wait"><span className="spinner" />{flow.label}</div>}
            {flow.step === "bar" && <CashStep total={total} onCancel={() => setFlow(null)} onPay={(given) => pay("bar", given)} />}
            {flow.step === "card" && (
              <div className="stack">
                <div className="pos-mhead"><CreditCard size={22} /><h2>Kartenzahlung</h2></div>
                <div className="pos-due"><small>Am Terminal eingeben</small><b className="num">{eur(flow.r.totalCents)}</b></div>
                <p className="muted">{d.testMode ? "Testversion: Es ist kein Terminal angeschlossen. Mit „Zahlung erfolgreich“ wird die Kartenzahlung simuliert." : d.terminal === "manuell"
                  ? "Betrag am Kartenterminal eingeben und den Gast zahlen lassen. Erst bestätigen, wenn das Terminal „Zahlung erfolgreich“ zeigt."
                  : "Der Betrag wurde an das Terminal gesendet. Bitte warten, bis der Gast gezahlt hat."}</p>
                <button className="btn pri block lg" onClick={() => start(async () => {
                  setFlow({ step: "busy", label: "Tickets werden ausgestellt …" });
                  const r = await confirmCard(flow.r.orderId, d.event!.id, checkIn);
                  if (r.ok) setFlow({ step: "done", r: { ...r, orderNo: flow.r.orderNo }, method: "karte" }); else { setFlow(null); setErr(r.error); }
                })}><Check size={20} />Zahlung erfolgreich</button>
                <button className="btn block" onClick={() => start(async () => { await cancelPending(flow.r.orderId); setFlow(null); setErr("Kartenzahlung abgebrochen, nichts gebucht."); })}>Abgebrochen / abgelehnt</button>
              </div>
            )}
            {flow.step === "online" && (
              <div className="stack" style={{ alignItems: "center", textAlign: "center" }}>
                <div className="pos-mhead"><QrCode size={22} /><h2>Online bezahlen</h2></div>
                <div className="pos-due"><b className="num">{eur(flow.r.totalCents)}</b></div>
                <div className="pos-qr" dangerouslySetInnerHTML={{ __html: flow.r.payQr ?? "" }} />
                <p className="muted">Gast scannt den Code mit dem Handy und zahlt dort (Apple Pay, Google Pay, Karte, PayPal …). Die Tickets erscheinen danach direkt auf seinem Handy. Diese Anzeige springt automatisch weiter.</p>
                {flow.r.payUrl && <a href={flow.r.payUrl} target="_blank" rel="noreferrer" className="dim pos-paylink" style={{ fontSize: ".8rem" }}>Zahlungslink öffnen</a>}
                <div className="pos-wait small"><span className="spinner" />Warte auf Zahlung …</div>
                <button className="btn block" onClick={() => start(async () => { await cancelPending(flow.r.orderId); setFlow(null); })}>Abbrechen</button>
              </div>
            )}
            {flow.step === "done" && <DoneStep flow={flow} checkedIn={checkIn} onNext={reset} />}
          </div>
        </div>, document.body,
      )}
    </div>
  );
}

function CashStep({ total, onCancel, onPay }: { total: number; onCancel: () => void; onPay: (given: number) => void }) {
  const [given, setGiven] = useState("");
  const g = Math.round(parseFloat(given.replace(",", ".")) * 100) || 0;
  const quick = [...new Set([total, ...[500, 1000, 2000, 5000, 10000].map((s) => Math.ceil(total / s) * s)])].filter((x) => x >= total).sort((a, b) => a - b).slice(0, 4);
  return (
    <div className="stack">
      <div className="pos-mhead"><Banknote size={22} /><h2>Barzahlung</h2><button className="icon-btn" onClick={onCancel} aria-label="Zurück"><X size={20} /></button></div>
      <div className="pos-due"><small>Zu zahlen</small><b className="num">{eur(total)}</b></div>
      <div className="pos-quick">{quick.map((q) => <button key={q} className={`btn ${g === q ? "pri" : ""}`} onClick={() => setGiven((q / 100).toFixed(2).replace(".", ","))}>{q === total ? "Passend" : eur(q)}</button>)}</div>
      <label className="field"><span>Gegeben (€)</span><input inputMode="decimal" value={given} onChange={(e) => setGiven(e.target.value)} placeholder={(total / 100).toFixed(2).replace(".", ",")} autoFocus /></label>
      <div className={`pos-change ${g && g < total ? "bad" : ""}`}><span>Rückgeld</span><b className="num">{g ? (g < total ? "zu wenig" : eur(g - total)) : "–"}</b></div>
      <button className="btn pri block lg" disabled={!!g && g < total} onClick={() => onPay(g || total)}><Check size={20} />Bezahlt, Tickets ausstellen</button>
    </div>
  );
}

function DoneStep({ flow, checkedIn, onNext }: { flow: Extract<Flow, { step: "done" }>; checkedIn: boolean; onNext: () => void }) {
  const [qr, setQr] = useState<string | null>(null);
  const r = flow.r;
  const link = typeof window !== "undefined" ? `${window.location.origin}/bestellung/${r.orderId}?t=${r.token}` : "";
  return (
    <div className="stack">
      <div className="pos-ok"><Check size={34} /></div>
      <h2 style={{ textAlign: "center" }}>Bezahlt{flow.method === "bar" ? " (bar)" : flow.method === "karte" ? " mit Karte" : " online"}</h2>
      {flow.method === "bar" && r.changeCents !== undefined && (
        <div className="pos-due"><small>Rückgeld</small><b className="num">{eur(r.changeCents)}</b></div>
      )}
      <div className="pos-tk">
        {(r.tickets ?? []).map((t) => <div key={t.ticket_no}><span className="mono">{t.ticket_no}</span><span className="dim">{t.category}</span></div>)}
        {checkedIn && (r.tickets?.length ?? 0) > 0 && <div className="chip ok" style={{ alignSelf: "flex-start" }}>Eingelassen</div>}
      </div>
      {qr && <div className="stack" style={{ alignItems: "center", textAlign: "center" }}>
        <div className="pos-qr" dangerouslySetInnerHTML={{ __html: qr }} />
        <p className="muted" style={{ fontSize: ".85rem" }}>Gast scannt den Code und hat die Tickets auf dem Handy.</p>
      </div>}
      <div className="grid2">
        <a className="btn" href={`/kasse/beleg/${r.orderId}`} target="_blank" rel="noreferrer"><Printer size={18} />Drucken</a>
        <button className="btn" onClick={async () => setQr(await QRCode.toString(link, { type: "svg", margin: 1 }))}><Smartphone size={18} />Aufs Handy</button>
      </div>
      <button className="btn pri block lg" onClick={onNext}>Nächster Gast</button>
    </div>
  );
}

function ShiftMenu({ d }: { d: PosData }) {
  const s = d.summary;
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="btn sm pos-menu" onClick={() => setOpen(true)}><Settings size={16} /><span>Schicht</span></button>
      {open && createPortal(
        <div className="pos-panel" role="dialog" aria-modal="true" aria-label="Schicht">
         <div className="pos-panel-in">
          <div className="row between"><h2 className="sheet-title">{d.shift.register} · seit {hm(d.shift.opened_at)} Uhr</h2><button className="icon-btn" onClick={() => setOpen(false)} aria-label="Schließen"><X size={20} /></button></div>
          <div className="pos-kpis">
            <div><small>Umsatz</small><b className="num">{eur(s.total_cents)}</b></div>
            <div><small>Tickets</small><b className="num">{s.tickets}</b></div>
            <div><small>Bar</small><b className="num">{eur(s.bar_cents)}</b></div>
            <div><small>Karte</small><b className="num">{eur(s.karte_cents)}</b></div>
            <div><small>Online</small><b className="num">{eur(s.online_cents)}</b></div>
            <div><small>Soll in der Kasse</small><b className="num">{eur(s.expected_cash_cents)}</b></div>
          </div>
          <h3 style={{ marginTop: 14 }}>Letzte Verkäufe</h3>
          {d.recent.length === 0 && <p className="dim">Noch keine Verkäufe.</p>}
          <ul className="pos-recent">
            {d.recent.map((o) => (
              <li key={o.id}>
                <span className="grow"><b className="mono">{o.order_no}</b><small className="dim">{hm(o.created_at)} · {o.status === "pending" ? "wartet auf Zahlung" : `${o.tickets} Tickets · ${METHOD[o.method ?? ""] ?? "Online"}`}</small></span>
                <span className="num">{eur(o.total_cents)}</span>
                {o.status === "refunded" ? <span className="chip bad">storniert</span> : o.status === "pending" ? (
                  <form action={cancelPendingForm} className="row" style={{ gap: 6 }}><span className="chip warn">offen</span><input type="hidden" name="order_id" value={o.id} /><button className="btn sm" title="Nicht bezahlt: Bestellung verwerfen">Verwerfen</button></form>
                ) : (
                  <span className="row" style={{ gap: 6 }}>
                    <a className="icon-btn" href={`/kasse/beleg/${o.id}`} target="_blank" rel="noreferrer" aria-label="Beleg"><Receipt size={18} /></a>
                    {d.canRefund && <form action={refundSale} onSubmit={(e) => { if (!confirm(`${o.order_no} stornieren? ${eur(o.total_cents)} an den Gast zurückgeben.`)) e.preventDefault(); }}>
                      <input type="hidden" name="order_id" value={o.id} /><button className="btn sm danger">Storno</button></form>}
                  </span>
                )}
              </li>
            ))}
          </ul>
          <form action={closeShift} className="stack pos-close">
            <h3>Kasse schließen</h3>
            <input type="hidden" name="shift_id" value={d.shift.id} />
            <label className="field"><span>Gezähltes Bargeld (€), Soll {eur(s.expected_cash_cents)}</span><input name="counted_cash" inputMode="decimal" required /></label>
            <label className="field"><span>Notiz</span><input name="note" /></label>
            <button className="btn block">Kassensturz und Bericht</button>
          </form>
          <div className="row" style={{ gap: 8, marginTop: 12 }}>
            {d.canScan && <Link href="/einlass" className="btn sm"><ScanLine size={15} />Scanner</Link>}
            {d.canAdmin && <Link href="/admin" className="btn sm">Verwaltung</Link>}
            <form action="/auth/logout" method="post"><button className="btn sm ghost"><LogOut size={15} />Abmelden</button></form>
          </div>
         </div>
        </div>, document.body,
      )}
    </>
  );
}
