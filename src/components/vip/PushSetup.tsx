"use client";
import { useCallback, useEffect, useState } from "react";
import { BellOff, BellRing, Send, Share } from "lucide-react";

// Push-Nachrichten für die VIP-App: Gerät anmelden, damit neue Aufträge auch bei gesperrtem Handy ankommen.
type State = "loading" | "unsupported" | "ios-install" | "off" | "denied" | "on" | "app";

function b64ToBytes(b64: string) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}
const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const standalone = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;

async function registration() {
  return navigator.serviceWorker.register("/vip-sw.js", { scope: "/vip" });
}

export function PushSetup({ vapidKey, zoneIds = [], kinds = ["order", "call", "bill"], compact = false }: {
  vapidKey: string | null; zoneIds?: string[]; kinds?: string[]; compact?: boolean;
}) {
  const [state, setState] = useState<State>("loading");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const zk = zoneIds.join(","), kk = kinds.join(",");
  const save = useCallback(async (sub: PushSubscription) => {
    const r = await fetch("/api/vip/push", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subscription: sub.toJSON(), zone_ids: zk ? zk.split(",") : [], kinds: kk ? kk.split(",") : [], device: navigator.userAgent.slice(0, 120) }),
    });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? "Speichern fehlgeschlagen.");
  }, [zk, kk]);

  // Zustand ermitteln; ist das Gerät schon angemeldet, Ecken/Art aktuell halten
  useEffect(() => {
    let stop = false;
    (async () => {
      // Mitarbeiter-App (Android/iOS): Web Push gibt es dort nicht
      if (document.documentElement.hasAttribute("data-app")) return setState("app");
      if (!vapidKey || !("serviceWorker" in navigator)) return setState("unsupported");
      if (!("PushManager" in window) || !("Notification" in window)) return setState(isIos() && !standalone() ? "ios-install" : "unsupported");
      if (Notification.permission === "denied") return setState("denied");
      const reg = await registration();
      const sub = await reg.pushManager.getSubscription();
      if (stop) return;
      if (sub) { setState("on"); save(sub).catch(() => {}); } else setState("off");
    })().catch(() => setState("unsupported"));
    return () => { stop = true; };
  }, [vapidKey, save]);

  async function enable() {
    if (!vapidKey) return;
    setBusy(true); setMsg(null);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") { setState(perm === "denied" ? "denied" : "off"); return; }
      const reg = await registration();
      await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(vapidKey) });
      await save(sub);
      setState("on");
      setMsg("Push ist an. Tipp: einmal „Test“ drücken und das Handy sperren.");
    } catch (e) { setMsg((e as Error).message || "Hat nicht geklappt."); }
    finally { setBusy(false); }
  }
  async function disable() {
    setBusy(true);
    try {
      const reg = await registration();
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await fetch("/api/vip/push", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) });
        await sub.unsubscribe();
      }
      setState("off"); setMsg(null);
    } finally { setBusy(false); }
  }
  async function test() {
    setBusy(true); setMsg(null);
    try {
      const r = await fetch("/api/vip/push", { method: "PUT" });
      const j = await r.json();
      setMsg(j.error ?? (j.sent ? "Testnachricht gesendet." : "Kein Gerät angemeldet. Bitte Push neu einschalten."));
    } finally { setBusy(false); }
  }

  if (state === "loading" || state === "unsupported") {
    return state === "unsupported" && !compact ? <div className="notice vb-push"><BellOff size={16} /> Dieses Gerät/dieser Browser kann keine Push-Nachrichten. Neue Aufträge kommen nur bei geöffneter App.</div> : null;
  }
  if (state === "app") {
    return compact ? null : <div className="notice vb-push"><BellRing size={16} /><span className="grow" style={{ flexBasis: 200 }}>In der App kommen neue Aufträge, solange diese Seite offen ist. Ton oben rechts einschalten und Bildschirm anlassen.</span></div>;
  }
  if (state === "ios-install") {
    return (
      <div className="notice vb-push">
        <Share size={16} />
        <span className="grow" style={{ flexBasis: 200 }}>Für Push auf dem iPhone: in Safari unten auf <b>Teilen</b> tippen, <b>Zum Home-Bildschirm</b> wählen und die VIP-App von dort öffnen.</span>
      </div>
    );
  }
  if (state === "denied") {
    return <div className="notice bad vb-push"><BellOff size={16} /><span className="grow" style={{ flexBasis: 200 }}>Benachrichtigungen sind für diese Seite blockiert. In den Einstellungen des Handys/Browsers erlauben, dann neu laden.</span></div>;
  }
  if (state === "off") {
    return (
      <div className="notice vb-push">
        <BellRing size={16} />
        <span className="grow" style={{ flexBasis: 200 }}>Push einschalten: neue Aufträge kommen dann auch bei gesperrtem Handy.</span>
        <button className="btn sm pri" onClick={enable} disabled={busy}>Push einschalten</button>
        {msg && <span className="dim" style={{ width: "100%" }}>{msg}</span>}
      </div>
    );
  }
  return (
    <div className="notice ok vb-push">
      <BellRing size={16} />
      <span className="grow">Push ist an{zoneIds.length ? " für deine gewählten Ecken" : ""}{kinds.length === 1 && kinds[0] === "order" ? " (nur Bestellungen)" : ""}.</span>
      <button className="btn sm" onClick={test} disabled={busy}><Send size={14} />Test</button>
      <button className="btn sm ghost" onClick={disable} disabled={busy}>Aus</button>
      {msg && <span className="dim" style={{ width: "100%" }}>{msg}</span>}
    </div>
  );
}
