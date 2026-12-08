"use client";
import { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";

// Schlanker QR-Scanner (Kamera + BarcodeDetector, sonst jsQR). Meldet jeden erkannten Inhalt einmal.
export function QrScan({ onCode, hint }: { onCode: (text: string) => void; hint?: string }) {
  const video = useRef<HTMLVideoElement>(null);
  const [cam, setCam] = useState<"off" | "on" | "error">("off");
  const last = useRef({ code: "", at: 0 });

  useEffect(() => {
    if (cam !== "on") return;
    let stop = false, raf = 0;
    let stream: MediaStream | null = null;
    const canvas = document.createElement("canvas");
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
        const v = video.current!;
        v.srcObject = stream;
        await v.play();
        const detector = window.BarcodeDetector ? new window.BarcodeDetector({ formats: ["qr_code"] }) : null;
        const tick = async () => {
          if (stop) return;
          if (v.readyState >= 2) {
            let code: string | null = null;
            if (detector) { try { code = (await detector.detect(v))[0]?.rawValue ?? null; } catch {} }
            else {
              const w = (canvas.width = v.videoWidth), h = (canvas.height = v.videoHeight);
              const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
              ctx.drawImage(v, 0, 0, w, h);
              code = jsQR(ctx.getImageData(0, 0, w, h).data, w, h)?.data ?? null;
            }
            if (code && (code !== last.current.code || Date.now() - last.current.at > 4000)) {
              last.current = { code, at: Date.now() };
              try { navigator.vibrate?.(60); } catch {}
              onCode(code);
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
  }, [cam, onCode]);

  return (
    <div className="viewfinder">
      {cam === "on" ? <video ref={video} playsInline muted /> : (
        <div className="result" style={{ background: "transparent", color: "var(--muted)" }}>
          {cam === "error" ? <p>Kamera nicht verfügbar. Bitte Kamera-Zugriff erlauben.</p> : <button className="btn pri" onClick={() => setCam("on")}>Kamera starten</button>}
          {cam === "off" && hint && <p style={{ fontSize: ".85rem" }}>{hint}</p>}
        </div>
      )}
    </div>
  );
}
