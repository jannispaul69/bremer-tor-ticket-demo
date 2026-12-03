"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Drawer } from "vaul";
import { BellRing, Check, Clock, Minus, Plus, Receipt, ShoppingBag, X } from "lucide-react";
import { eur } from "@/lib/format";

type Item = { id: string; category: string | null; name: string; description: string | null; price_cents: number };
type Req = { id: string; kind: "order" | "call" | "bill"; items: { name: string; qty: number; price_cents: number }[]; total_cents: number; note: string | null; status: "new" | "accepted" | "done" | "cancelled"; created_at: string; accepted_name: string | null };

const KIND = { order: "Bestellung", call: "Betreuer gerufen", bill: "Rechnung angefordert" } as const;
const hm = (iso: string) => new Date(iso).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });

function statusText(r: Req) {
  if (r.status === "new") return { t: "gesendet, wird gleich angenommen", c: "warn" };
  if (r.status === "accepted") return { t: `${r.accepted_name ?? "Dein Betreuer"} ist unterwegs`, c: "acc" };
  if (r.status === "done") return { t: r.kind === "order" ? "serviert" : "erledigt", c: "ok" };
  return { t: "storniert, bitte Personal ansprechen", c: "bad" };
}

export function VipGuest({ token, menu }: { token: string; menu: Item[] }) {
  const [q, setQ] = useState<Record<string, number>>({});
  const [note, setNote] = useState("");
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [reqs, setReqs] = useState<Req[]>([]);
  const [closed, setClosed] = useState<string | null>(null);

  const groups = useMemo(() => {
    const m = new Map<string, Item[]>();
    for (const i of menu) { const k = i.category || "Karte"; m.set(k, [...(m.get(k) ?? []), i]); }
    return [...m.entries()];
  }, [menu]);
  const lines = menu.filter((m) => q[m.id]).map((m) => ({ ...m, qty: q[m.id] }));
  const count = lines.reduce((s, l) => s + l.qty, 0);
  const total = lines.reduce((s, l) => s + l.qty * l.price_cents, 0);

  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/vip/tisch?token=${encodeURIComponent(token)}`, { cache: "no-store" });
      const j = await r.json();
      setClosed(j.open ? null : j.error ?? "Der VIP-Service ist gerade geschlossen.");
      setReqs(j.requests ?? []);
    } catch { /* offline: beim nächsten Mal */ }
  }, [token]);
  useEffect(() => {
    load();
    const t = setInterval(() => { if (document.visibilityState === "visible") load(); }, 6000);
    return () => clearInterval(t);
  }, [load]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 4000); return () => clearTimeout(t); }, [toast]);

  async function send(kind: Req["kind"]) {
    setBusy(kind); setErr(null);
    try {
      const r = await fetch("/api/vip/tisch", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, kind, note: kind === "order" ? note : undefined, items: kind === "order" ? lines.map((l) => ({ id: l.id, qty: l.qty })) : [] }),
      });
      const j = await r.json();
      if (!r.ok) { setErr(j.error ?? "Hat nicht geklappt."); return; }
      if (kind === "order") { setQ({}); setNote(""); setOpen(false); }
      navigator.vibrate?.(40);
      setToast(j.duplicate ? "Ist schon unterwegs, dein Betreuer weiß Bescheid." : kind === "order" ? "Bestellung gesendet." : kind === "call" ? "Dein Betreuer kommt gleich." : "Die Rechnung kommt gleich an den Tisch.");
      load();
    } catch { setErr("Keine Verbindung. Bitte erneut versuchen."); }
    finally { setBusy(null); }
  }

  const openCall = reqs.find((r) => r.kind === "call" && (r.status === "new" || r.status === "accepted"));
  const openBill = reqs.find((r) => r.kind === "bill" && (r.status === "new" || r.status === "accepted"));

  if (closed) return <div className="card pad stack"><h3>Gerade geschlossen</h3><p className="muted">{closed}</p></div>;

  return (
    <>
      <div className="vg-actions">
        <button className={`vg-big ${openCall ? "is-on" : ""}`} onClick={() => send("call")} disabled={!!busy}>
          <BellRing size={26} strokeWidth={1.8} />
          <b>{openCall ? "Betreuer kommt" : "Betreuer rufen"}</b>
          <span>{openCall ? (openCall.status === "accepted" ? `${openCall.accepted_name ?? "Betreuer"} ist unterwegs` : "Anfrage ist raus") : "Kommt zu deinem Tisch"}</span>
        </button>
        <button className={`vg-big ${openBill ? "is-on" : ""}`} onClick={() => send("bill")} disabled={!!busy}>
          <Receipt size={26} strokeWidth={1.8} />
          <b>{openBill ? "Rechnung kommt" : "Rechnung bitte"}</b>
          <span>Bar oder Karte am Tisch</span>
        </button>
      </div>
      {err && !open && <div className="notice bad">{err}</div>}

      {reqs.length > 0 && (
        <section className="stack" style={{ gap: 8 }}>
          <h3>Deine Aufträge</h3>
          {reqs.slice(0, 6).map((r) => {
            const s = statusText(r);
            return (
              <div key={r.id} className="card vg-req">
                <div className="row between" style={{ gap: 8 }}>
                  <b>{KIND[r.kind]}</b>
                  <span className="dim mono" style={{ fontSize: ".8rem" }}>{hm(r.created_at)}</span>
                </div>
                {r.items.length > 0 && <div className="muted" style={{ fontSize: ".88rem" }}>{r.items.map((i) => `${i.qty}× ${i.name}`).join(", ")}</div>}
                <span className={`chip ${s.c}`} style={{ alignSelf: "flex-start" }}>
                  {r.status === "done" ? <Check size={13} /> : r.status === "cancelled" ? <X size={13} /> : <Clock size={13} />}{s.t}
                </span>
              </div>
            );
          })}
        </section>
      )}

      {menu.length > 0 ? (
        <section className="stack" style={{ gap: 18 }}>
          <h2>Karte</h2>
          {groups.map(([cat, items]) => (
            <div key={cat} className="stack" style={{ gap: 0 }}>
              <div className="label" style={{ marginBottom: 4 }}>{cat}</div>
              {items.map((i) => (
                <div key={i.id} className="vg-item">
                  <div className="grow">
                    <div className="vg-name">{i.name}</div>
                    {i.description && <div className="dim" style={{ fontSize: ".82rem" }}>{i.description}</div>}
                    <div className="vg-price">{i.price_cents ? eur(i.price_cents) : "ohne Aufpreis"}</div>
                  </div>
                  {q[i.id] ? (
                    <div className="stepper" role="group" aria-label={i.name}>
                      <button type="button" aria-label="weniger" onClick={() => setQ({ ...q, [i.id]: q[i.id] - 1 })}><Minus size={16} /></button>
                      <span aria-live="polite">{q[i.id]}</span>
                      <button type="button" aria-label="mehr" disabled={q[i.id] >= 20} onClick={() => setQ({ ...q, [i.id]: q[i.id] + 1 })}><Plus size={16} /></button>
                    </div>
                  ) : (
                    <button className="btn sm vg-add" onClick={() => setQ({ ...q, [i.id]: 1 })} aria-label={`${i.name} hinzufügen`}><Plus size={16} /></button>
                  )}
                </div>
              ))}
            </div>
          ))}
          <p className="dim" style={{ fontSize: ".8rem" }}>Bezahlt wird beim Betreuer, bar oder mit Karte. Alle Preise inkl. MwSt.</p>
        </section>
      ) : (
        <p className="muted">Für diese Ecke ist heute keine Karte hinterlegt. Ruf einfach deinen Betreuer.</p>
      )}

      <Drawer.Root open={open} onOpenChange={setOpen}>
        {count > 0 && (
          <div className="vg-bar">
            <Drawer.Trigger className="btn pri block vg-cta"><ShoppingBag size={18} />{count} {count === 1 ? "Artikel" : "Artikel"} · {eur(total)}<span className="grow" />Bestellen</Drawer.Trigger>
          </div>
        )}
        <Drawer.Portal>
          <Drawer.Overlay className="sheet-overlay" />
          <Drawer.Content className="sheet" aria-describedby={undefined}>
            <div className="sheet-handle" />
            <Drawer.Title className="sheet-title" style={{ padding: "4px 4px 10px" }}>Deine Bestellung</Drawer.Title>
            <div className="stack" style={{ gap: 4 }}>
              {lines.map((l) => (
                <div key={l.id} className="sumline"><span>{l.qty}× {l.name}</span><span className="num">{eur(l.qty * l.price_cents)}</span></div>
              ))}
              <div className="sumline total"><span>Summe</span><span className="num">{eur(total)}</span></div>
            </div>
            <label className="field" style={{ marginTop: 12 }}><span>Wunsch an den Betreuer (optional)</span>
              <input value={note} onChange={(e) => setNote(e.target.value.slice(0, 300))} placeholder="z. B. 6 Gläser, Filler: Red Bull" />
            </label>
            {err && <div className="notice bad" style={{ marginTop: 10 }}>{err}</div>}
            <button className="btn pri block" style={{ marginTop: 14, padding: "14px 16px" }} disabled={!!busy || !count} onClick={() => send("order")}>
              {busy === "order" ? "Wird gesendet …" : `Jetzt bestellen · ${eur(total)}`}
            </button>
            <p className="dim" style={{ fontSize: ".78rem", marginTop: 8 }}>Bezahlt wird beim Betreuer, bar oder mit Karte.</p>
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>

      {toast && <div className="vg-toast" role="status"><Check size={18} />{toast}</div>}
    </>
  );
}
