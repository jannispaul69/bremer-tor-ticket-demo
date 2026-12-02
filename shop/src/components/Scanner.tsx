"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import jsQR from "jsqr";

type Res = { result: string; ticket_no?: string; holder?: string; category?: string; event?: string; addons?: string[]; checked_in_at?: string; manual?: boolean; sold?: number; inside?: number; error?: string };

const VIEW: Record<string, [string, string, string]> = {
  ok: ["ok", "✓", "Gültig"],
  already_used: ["warn", "!", "Schon eingelassen"],
  invalid: ["bad", "✕", "Ungültig"],
  wrong_event: ["bad", "✕", "Andere Veranstaltung"],
  cancelled: ["bad", "✕", "Storniert"],
  undone: ["warn", "↺", "Einlass zurückgenommen"],
};

declare global { interface Window { BarcodeDetector?: new (o: { formats: string[] }) => { detect: (s: CanvasImageSource) => Promise<{ rawValue: string }[]> } } }

export function Scanner({ eventId, title, when }: { eventId: string; title: string; when: string }) {
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const busy = useRef(false);
  const lastCode = useRef<{ code: string; at: number }>({ code: "", at: 0 });
  const [res, setRes] = useState<Res | null>(null);
  const [counts, setCounts] = useState<{ sold?: number; inside?: number }>({});
  const [cam, setCam] = useState<"off" | "on" | "error">("off");
  const [device, setDevice] = useState("Eingang 1");
  const [manual, setManual] = useState("");
  const [log, setLog] = useState<(Res & { at: string })[]>([]);

  useEffect(() => { try { setDevice(localStorage.getItem("btt_device") || "Eingang 1"); } catch {} }, []);

  const submit = useCallback(async (raw: string, undo = false) => {
    if (busy.current) return;
    busy.current = true;
    try {
      const r = await fetch("/api/scan", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ raw, event_id: eventId, device, undo }) });
      const j: Res = await r.json();
      if (!r.ok) { setRes({ result: "invalid", error: j.error || "Fehler" }); return; }
      setRes(j); setCounts({ sold: j.sold, inside: j.inside });
      setLog((l) => [{ ...j, at: new Date().toLocaleTimeString("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit", second: "2-digit" }) }, ...l].slice(0, 30));
      try { navigator.vibrate?.(j.result === "ok" ? 80 : [200, 80, 200]); } catch {}
    } catch {
      setRes({ result: "invalid", error: "Keine Verbindung. Bitte Netz prüfen." });
    } finally {
      busy.current = false;
    }
  }, [eventId, device]);

  // Kamera + Erkennung (BarcodeDetector, sonst jsQR)
  useEffect(() => {
    if (cam !== "on") return;
    let stream: MediaStream | null = null; let raf = 0; let stop = false;
    const detector = window.BarcodeDetector ? new window.BarcodeDetector({ formats: ["qr_code"] }) : null;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
        if (!video.current) return;
        video.current.srcObject = stream; await video.current.play();
        const tick = async () => {
          if (stop || !video.current) return;
          const v = video.current;
          if (v.readyState >= 2 && !busy.current) {
            let code: string | null = null;
            if (detector) {
              try { code = (await detector.detect(v))[0]?.rawValue ?? null; } catch {}
            } else {
              canvas.current ||= document.createElement("canvas");
              const c = canvas.current; const w = 480; const h = Math.round((v.videoHeight / v.videoWidth) * w) || 480;
              c.width = w; c.height = h;
              const ctx = c.getContext("2d", { willReadFrequently: true })!;
              ctx.drawImage(v, 0, 0, w, h);
              code = jsQR(ctx.getImageData(0, 0, w, h).data, w, h)?.data ?? null;
            }
            // Derselbe Code wird 4 Sekunden lang nicht erneut gesendet
            if (code && (code !== lastCode.current.code || Date.now() - lastCode.current.at > 4000)) {
              lastCode.current = { code, at: Date.now() };
              await submit(code);
            }
          }
          raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      } catch {
        setCam("error");
      }
    })();
    return () => { stop = true; cancelAnimationFrame(raf); stream?.getTracks().forEach((t) => t.stop()); };
  }, [cam, submit]);

  // Ergebnis nach 2,5 s ausblenden, damit der nächste Gast scannen kann
  useEffect(() => { if (!res) return; const t = setTimeout(() => setRes(null), 2500); return () => clearTimeout(t); }, [res]);

  const v = res ? VIEW[res.result] ?? VIEW.invalid : null;
  return (
    <div className="scan-wrap stack">
      <div className="row between">
        <div><div className="label">Einlass</div><h2>{title}</h2><div className="muted" style={{ fontSize: ".85rem" }}>{when}</div></div>
        <Link href="/einlass" className="btn sm ghost">Wechseln</Link>
      </div>
      <div className="row between card pad" style={{ padding: 12 }}>
        <span><b className="num" style={{ fontSize: "1.4rem" }}>{counts.inside ?? "–"}</b> <span className="muted">von {counts.sold ?? "–"} drin</span></span>
        <label className="row" style={{ gap: 6 }}><span className="dim" style={{ fontSize: ".8rem" }}>Gerät</span>
          <input value={device} onChange={(e) => { setDevice(e.target.value); try { localStorage.setItem("btt_device", e.target.value); } catch {} }} style={{ width: 130, padding: "5px 8px" }} /></label>
      </div>
      <div className="viewfinder">
        {cam === "on" ? <video ref={video} playsInline muted /> : (
          <div className="result" style={{ background: "transparent", color: "var(--muted)" }}>
            {cam === "error" ? <p>Kamera nicht verfügbar. Bitte Kamera-Zugriff erlauben oder Nummer unten eintippen.</p> : <button className="btn pri" onClick={() => setCam("on")}>Kamera starten</button>}
          </div>
        )}
        {res && v && (
          <div className={`result ${v[0]}`} role="status" aria-live="assertive">
            <div style={{ fontSize: "2.6rem", fontWeight: 700 }}>{v[1]}</div>
            <div className="big">{v[2]}</div>
            {res.error && <div>{res.error}</div>}
            {res.holder && <div style={{ fontSize: "1.15rem", fontWeight: 600 }}>{res.holder}</div>}
            {res.category && <div>{res.category}</div>}
            {res.addons && res.addons.length > 0 && <div style={{ fontWeight: 700 }}>+ {res.addons.join(", ")}</div>}
            {res.result === "already_used" && res.checked_in_at && <div>um {new Date(res.checked_in_at).toLocaleTimeString("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" })} Uhr</div>}
            {res.result === "wrong_event" && res.event && <div>Ticket für: {res.event}</div>}
            {res.manual && <div style={{ fontSize: ".8rem" }}>manuell eingegeben, Ausweis prüfen</div>}
            <span className="mono" style={{ fontSize: ".85rem", opacity: .85 }}>{res.ticket_no}</span>
          </div>
        )}
      </div>
      <form className="row" onSubmit={(e) => { e.preventDefault(); if (manual.trim()) { submit(manual.trim()); setManual(""); } }}>
        <input className="grow" value={manual} onChange={(e) => setManual(e.target.value)} placeholder="Ticketnummer eintippen, z. B. BT-1231-00042-6" autoCapitalize="characters" style={{ flex: 1 }} />
        <button className="btn">Prüfen</button>
      </form>
      <div className="card pad stack">
        <h3>Letzte Scans</h3>
        {log.length === 0 && <p className="muted">Noch nichts gescannt.</p>}
        {log.map((l, i) => (
          <div className="row between" key={i} style={{ borderBottom: "1px solid var(--line)", paddingBottom: 6 }}>
            <span className="row" style={{ gap: 8 }}><span className={`chip ${VIEW[l.result]?.[0]}`}>{VIEW[l.result]?.[2] ?? l.result}</span>{l.holder}</span>
            <span className="row" style={{ gap: 8 }}><span className="dim mono" style={{ fontSize: ".78rem" }}>{l.at}</span>
              {l.result === "ok" && l.ticket_no && i === 0 && <button className="btn sm ghost" onClick={() => submit(l.ticket_no!, true)}>Rückgängig</button>}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
