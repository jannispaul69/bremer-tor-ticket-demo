"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeftRight, BellRing, Check, ChevronDown, Receipt, RotateCcw, ShoppingBag, Volume2, VolumeX, X } from "lucide-react";
import { eur } from "@/lib/format";
import { PushSetup } from "./PushSetup";

type Kind = "order" | "call" | "bill";
type Status = "new" | "accepted" | "done" | "cancelled";
type Req = {
  id: string; zone_id: string; table_id: string; kind: Kind; items: { name: string; qty: number; price_cents: number }[]; total_cents: number;
  note: string | null; status: Status; created_at: string; accepted_at: string | null; accepted_name: string | null; done_at: string | null;
};
type Zone = { id: string; name: string; note: string | null };
type Table = { id: string; zone_id: string; label: string };

const KIND: Record<Kind, { label: string; Icon: typeof BellRing }> = {
  order: { label: "Bestellung", Icon: ShoppingBag }, call: { label: "Ruft Betreuer", Icon: BellRing }, bill: { label: "Rechnung", Icon: Receipt },
};
const ZKEY = "btt_vip_zones";
const minutes = (iso: string, now: number) => Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60000));
const ago = (m: number) => (m < 1 ? "gerade eben" : `vor ${m} Min`);

/** Kurzer Doppelton bei neuen Aufträgen. Im lauten Club reicht er oft nicht, deshalb zusätzlich Vibration und Zähler im Titel. */
function beep(ctx: AudioContext | null) {
  if (!ctx) return;
  const t = ctx.currentTime;
  [0, 0.18].forEach((d, i) => {
    const o = ctx.createOscillator(); const g = ctx.createGain();
    o.type = "sine"; o.frequency.value = i ? 1320 : 880;
    g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(0.5, t + d + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.16);
    o.connect(g).connect(ctx.destination); o.start(t + d); o.stop(t + d + 0.17);
  });
}

export function VipBoard({ event, zones, tables, me, canSwitch, barOnly, vapidKey }: {
  event: { id: string; title: string; when: string; live: boolean; area: string; accent: string };
  zones: Zone[]; tables: Table[]; me: string; canSwitch: boolean; barOnly?: boolean; vapidKey: string | null;
}) {
  const [reqs, setReqs] = useState<Req[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const [mine, setMine] = useState<string[]>([]);
  const [kind, setKind] = useState<"all" | "order" | "call">(barOnly ? "order" : "all");
  const [sound, setSound] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [showDone, setShowDone] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState<string | null>(null);
  const seen = useRef<Set<string> | null>(null);
  const audio = useRef<AudioContext | null>(null);
  const tableById = useMemo(() => new Map(tables.map((t) => [t.id, t])), [tables]);
  const zoneById = useMemo(() => new Map(zones.map((z) => [z.id, z])), [zones]);

  useEffect(() => {
    try { const v = JSON.parse(localStorage.getItem(`${ZKEY}:${event.id}`) ?? "[]"); if (Array.isArray(v)) setMine(v.filter((x) => zoneById.has(x))); } catch {}
  }, [event.id, zoneById]);
  const toggleZone = (id: string | null) => {
    const next = id === null ? [] : mine.includes(id) ? mine.filter((x) => x !== id) : [...mine, id];
    setMine(next);
    try { localStorage.setItem(`${ZKEY}:${event.id}`, JSON.stringify(next)); } catch {}
  };

  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/vip/board?event=${event.id}`, { cache: "no-store" });
      if (r.status === 401) { setErr("Abgemeldet. Bitte neu anmelden."); return; }
      const j = await r.json();
      if (!r.ok) { setErr(j.error ?? "Fehler beim Laden."); return; }
      const list = j.requests as Req[];
      const fresh = list.filter((x) => x.status === "new" && seen.current && !seen.current.has(x.id));
      seen.current = new Set(list.map((x) => x.id));
      if (fresh.length) {
        if (sound) beep(audio.current);
        navigator.vibrate?.([120, 80, 120]);
      }
      setReqs(list); setOffline(false); setErr(null);
    } catch { setOffline(true); }
  }, [event.id, sound]);

  useEffect(() => {
    load();
    const t = setInterval(load, 4000);
    const c = setInterval(() => setNow(Date.now()), 20000);
    return () => { clearInterval(t); clearInterval(c); };
  }, [load]);

  // Push kam an, während die App offen ist: sofort neu laden statt auf das nächste Intervall zu warten
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const on = (e: MessageEvent) => { if (e.data?.type === "vip-push") load(); };
    navigator.serviceWorker.addEventListener("message", on);
    return () => navigator.serviceWorker.removeEventListener("message", on);
  }, [load]);

  // Bildschirm anlassen, solange die App offen ist
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const req = async () => { try { lock = await (navigator as unknown as { wakeLock?: { request: (t: string) => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request("screen") ?? null; } catch {} };
    req();
    const vis = () => { if (document.visibilityState === "visible") req(); };
    document.addEventListener("visibilitychange", vis);
    return () => { document.removeEventListener("visibilitychange", vis); lock?.release().catch(() => {}); };
  }, []);

  const inScope = (r: Req) => (!mine.length || mine.includes(r.zone_id)) && (kind === "all" || (kind === "order" ? r.kind === "order" : r.kind !== "order"));
  const visible = reqs.filter(inScope);
  const fresh = visible.filter((r) => r.status === "new").sort((a, b) => a.created_at.localeCompare(b.created_at));
  const working = visible.filter((r) => r.status === "accepted").sort((a, b) => (a.accepted_at ?? "").localeCompare(b.accepted_at ?? ""));
  const done = visible.filter((r) => r.status === "done" || r.status === "cancelled");
  const newAll = reqs.filter((r) => r.status === "new" && (!mine.length || mine.includes(r.zone_id))).length;

  useEffect(() => { document.title = newAll ? `(${newAll}) VIP-App` : "VIP-App"; }, [newAll]);

  async function act(r: Req, action: "accept" | "done" | "cancel" | "reopen") {
    setBusy(r.id + action); setConfirmCancel(null);
    try {
      const res = await fetch("/api/vip/board", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ event_id: event.id, id: r.id, action }) });
      const j = await res.json();
      if (!res.ok) setErr(j.error ?? "Hat nicht geklappt.");
      else setReqs((list) => list.map((x) => (x.id === r.id ? j.request : x)));
      load();
    } catch { setErr("Keine Verbindung."); }
    finally { setBusy(null); }
  }

  function enableSound() {
    if (!sound) {
      try { audio.current ??= new AudioContext(); audio.current.resume(); beep(audio.current); } catch {}
    }
    setSound(!sound);
  }

  const card = (r: Req) => {
    const t = tableById.get(r.table_id); const z = zoneById.get(r.zone_id);
    const m = minutes(r.created_at, now);
    const late = r.status === "new" ? (m >= 6 ? "bad" : m >= 3 ? "warn" : "") : "";
    const { label, Icon } = KIND[r.kind];
    return (
      <article key={r.id} className={`vb-card k-${r.kind} s-${r.status}`}>
        <header className="vb-card-head">
          <div className="grow">
            <div className="vb-table">{t?.label ?? "Tisch ?"}</div>
            <div className="vb-zone">{z?.name ?? ""}</div>
          </div>
          <div className="vb-kind"><Icon size={16} />{label}</div>
        </header>
        {r.items.length > 0 && (
          <ul className="vb-items">
            {r.items.map((i, n) => <li key={n}><b className="num">{i.qty}×</b> {i.name}</li>)}
          </ul>
        )}
        {r.note && <div className="vb-note">„{r.note}“</div>}
        <div className="vb-meta">
          <span className={`chip ${late}`}>{ago(m)}</span>
          {r.total_cents > 0 && <span className="num">{eur(r.total_cents)}</span>}
          {r.status === "accepted" && <span className="muted">{r.accepted_name === me ? "Du" : r.accepted_name} übernimmt</span>}
          {r.status === "done" && <span className="muted">erledigt{r.accepted_name ? ` von ${r.accepted_name}` : ""}</span>}
          {r.status === "cancelled" && <span className="chip bad">storniert</span>}
        </div>
        <div className="vb-btns">
          {r.status === "new" && <>
            <button className="btn pri grow" disabled={!!busy} onClick={() => act(r, "accept")}>Übernehmen</button>
            <button className="btn" disabled={!!busy} onClick={() => act(r, "done")} aria-label="Gleich erledigt"><Check size={18} /></button>
          </>}
          {r.status === "accepted" && <>
            <button className="btn pri grow" disabled={!!busy} onClick={() => act(r, "done")}><Check size={18} />{r.kind === "order" ? "Serviert" : "Erledigt"}</button>
            <button className="btn" disabled={!!busy} onClick={() => act(r, "reopen")} aria-label="Zurückgeben" title="Zurückgeben"><RotateCcw size={16} /></button>
          </>}
          {(r.status === "new" || r.status === "accepted") && (
            confirmCancel === r.id
              ? <button className="btn danger" disabled={!!busy} onClick={() => act(r, "cancel")}>Wirklich stornieren</button>
              : <button className="btn ghost" disabled={!!busy} onClick={() => setConfirmCancel(r.id)} aria-label="Stornieren" title="Stornieren"><X size={16} /></button>
          )}
          {(r.status === "done" || r.status === "cancelled") && <button className="btn sm ghost" disabled={!!busy} onClick={() => act(r, "reopen")}><RotateCcw size={14} />Wieder öffnen</button>}
        </div>
      </article>
    );
  };

  return (
    <div className="vb" style={{ ["--accent" as string]: event.accent }}>
      <div className="vb-top">
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="label">VIP-App · {event.area}</div>
          <h1 className="vb-title">{event.title}</h1>
          <div className="dim" style={{ fontSize: ".82rem" }}>
            {event.when} · {offline ? <span style={{ color: "var(--bad)" }}>keine Verbindung</span> : event.live ? <span style={{ color: "var(--ok)" }}>● live</span> : "Service noch nicht offen"}
          </div>
        </div>
        <button className={`icon-btn vb-sound ${sound ? "on" : ""}`} onClick={enableSound} aria-label={sound ? "Ton aus" : "Ton an"} title={sound ? "Ton aus" : "Ton an"}>
          {sound ? <Volume2 size={20} /> : <VolumeX size={20} />}
        </button>
        {canSwitch && <Link href="/vip?wahl=1" className="icon-btn" aria-label="Veranstaltung wechseln" title="Veranstaltung wechseln"><ArrowLeftRight size={18} /></Link>}
      </div>

      {zones.length > 1 && (
        <div className="filters vb-zones" role="group" aria-label="Meine Ecken">
          <a href="#" className={!mine.length ? "on" : ""} onClick={(e) => { e.preventDefault(); toggleZone(null); }}>Alle Ecken</a>
          {zones.map((z) => (
            <a href="#" key={z.id} className={mine.includes(z.id) ? "on" : ""} onClick={(e) => { e.preventDefault(); toggleZone(z.id); }}>{z.name}</a>
          ))}
        </div>
      )}
      <div className="vb-seg" role="tablist">
        {([["all", "Alles"], ["order", "Bestellungen"], ["call", "Rufe & Rechnung"]] as const).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={kind === k} className={kind === k ? "on" : ""} onClick={() => setKind(k)}>{l}</button>
        ))}
      </div>
      <PushSetup vapidKey={vapidKey} zoneIds={mine} kinds={barOnly ? ["order"] : ["order", "call", "bill"]} />
      {!sound && <div className="notice vb-hint"><Volume2 size={16} /> Tipp: Ton oben rechts einschalten, dann klingelt es bei neuen Aufträgen.</div>}
      {err && <div className="notice bad" onClick={() => setErr(null)}>{err}</div>}

      <section className="stack" style={{ gap: 10 }}>
        <h2 className="vb-h">Neu <span className="vb-count">{fresh.length}</span></h2>
        {fresh.length === 0 && <p className="dim">Keine neuen Aufträge.</p>}
        <div className="vb-grid">{fresh.map(card)}</div>
      </section>
      <section className="stack" style={{ gap: 10 }}>
        <h2 className="vb-h">In Arbeit <span className="vb-count">{working.length}</span></h2>
        {working.length === 0 && <p className="dim">Nichts in Arbeit.</p>}
        <div className="vb-grid">{working.map(card)}</div>
      </section>
      {done.length > 0 && (
        <section className="stack" style={{ gap: 10 }}>
          <button className="vb-h vb-toggle" onClick={() => setShowDone(!showDone)}>
            Erledigt (45 Min) <span className="vb-count">{done.length}</span><ChevronDown size={18} style={{ transform: showDone ? "rotate(180deg)" : undefined }} />
          </button>
          {showDone && <div className="vb-grid">{done.map(card)}</div>}
        </section>
      )}
    </div>
  );
}
