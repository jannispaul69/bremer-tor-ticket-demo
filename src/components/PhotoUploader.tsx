"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ImagePlus, LoaderCircle, TriangleAlert } from "lucide-react";
import "@/app/gallery.css";

type Item = { key: string; name: string; state: "wait" | "prep" | "up" | "ok" | "err"; msg?: string; preview?: string };

const FULL = 2400, THUMB = 640;

/** Verkleinert ein Foto im Browser (spart Datenvolumen am Handy und bleibt unter der Upload-Grenze). */
async function shrink(file: File, max: number, quality: number) {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" } as ImageBitmapOptions);
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * s), h = Math.round(bmp.height * s);
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  c.getContext("2d")!.drawImage(bmp, 0, 0, w, h);
  bmp.close?.();
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", quality));
  if (!blob) throw new Error("Bild konnte nicht gelesen werden.");
  return { blob, w, h };
}

/**
 * Mehrere Bilder auswählen oder fotografieren und nacheinander hochladen (2 gleichzeitig).
 * token = Fotografen-Zugang, eventId = Upload durch die Verwaltung.
 */
export function PhotoUploader({ token, eventId, photographer }: { token?: string; eventId?: string; photographer?: string }) {
  const [items, setItems] = useState<Item[]>([]);
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const set = (key: string, p: Partial<Item>) => setItems((l) => l.map((i) => (i.key === key ? { ...i, ...p } : i)));

  async function one(file: File, key: string) {
    try {
      set(key, { state: "prep" });
      const full = await shrink(file, FULL, 0.86);
      const thumb = await shrink(file, THUMB, 0.8);
      set(key, { state: "up", preview: URL.createObjectURL(thumb.blob) });
      const fd = new FormData();
      if (token) fd.set("token", token);
      if (eventId) fd.set("event_id", eventId);
      if (photographer) fd.set("photographer", photographer);
      fd.set("file", full.blob, "bild.jpg");
      fd.set("thumb", thumb.blob, "vorschau.jpg");
      fd.set("width", String(full.w)); fd.set("height", String(full.h)); fd.set("name", file.name);
      let res: Response | null = null;
      for (let attempt = 0; attempt < 3; attempt++) {
        try { res = await fetch("/api/galerie/upload", { method: "POST", body: fd }); } catch { res = null; }
        if (res && res.status < 500) break;
        await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
      }
      const j = res ? await res.json().catch(() => ({})) : {};
      if (!res?.ok) throw new Error(j.error || "Hochladen fehlgeschlagen. Verbindung prüfen.");
      set(key, { state: "ok" });
    } catch (e) {
      set(key, { state: "err", msg: (e as Error).message.includes("decode") || (e as Error).name === "InvalidStateError" ? "Format wird nicht unterstützt." : (e as Error).message });
    }
  }

  async function add(files: FileList | File[]) {
    const list = Array.from(files).filter((f) => f.type.startsWith("image/") || /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name));
    if (!list.length) return;
    const fresh = list.map((f, i) => ({ file: f, key: `${Date.now()}-${i}-${f.name}` }));
    setItems((l) => [...fresh.map(({ file, key }) => ({ key, name: file.name, state: "wait" as const })), ...l]);
    setBusy(true);
    const queue = [...fresh];
    await Promise.all([0, 1].map(async () => { for (let n = queue.shift(); n; n = queue.shift()) await one(n.file, n.key); }));
    setBusy(false);
    router.refresh();
  }

  const done = items.filter((i) => i.state === "ok").length;
  const errs = items.filter((i) => i.state === "err").length;
  const open = items.filter((i) => i.state === "wait" || i.state === "prep" || i.state === "up").length;

  return (
    <div className="stack">
      <div
        className={`dropzone ${drag ? "on" : ""}`}
        onClick={() => input.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); add(e.dataTransfer.files); }}
        role="button" tabIndex={0} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && input.current?.click()}
      >
        <ImagePlus size={30} strokeWidth={1.6} />
        <b>Bilder auswählen</b>
        <span className="dim">Mehrere auf einmal möglich · JPEG, PNG, HEIC · am Computer auch per Ziehen</span>
        <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => { if (e.target.files) add(e.target.files); e.target.value = ""; }} />
      </div>
      {items.length > 0 && (
        <div className="stack" style={{ gap: 8 }}>
          <div className="row between">
            <b>{busy ? `Lade hoch … noch ${open}` : `${done} hochgeladen`}{errs ? ` · ${errs} fehlgeschlagen` : ""}</b>
            {!busy && <button type="button" className="btn sm ghost" onClick={() => setItems([])}>Liste leeren</button>}
          </div>
          <div className="bar"><i style={{ width: `${items.length ? ((done + errs) / items.length) * 100 : 0}%` }} /></div>
          <ul className="up-list">
            {items.slice(0, 60).map((i) => (
              <li key={i.key} className={i.state}>
                <span className="up-thumb" style={i.preview ? { backgroundImage: `url('${i.preview}')` } : undefined} />
                <span className="grow up-name">{i.name}{i.msg && <small className="bad-t">{i.msg}</small>}</span>
                {i.state === "ok" ? <Check size={18} className="ok-t" /> : i.state === "err" ? <TriangleAlert size={18} className="bad-t" /> : <LoaderCircle size={18} className="spin" />}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
