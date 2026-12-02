"use client";
import { useEffect, useRef, useState } from "react";

/** Logo eines Hauses; lädt das Bild nicht, wird stattdessen der Name gezeigt. */
export function Logo({ src, name, className }: { src: string | null; name: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  const ref = useRef<HTMLImageElement>(null);
  // Fehler, die vor dem Hydrieren passiert sind, löst onError nicht mehr aus.
  useEffect(() => { const i = ref.current; if (i && i.complete && i.naturalWidth === 0) setFailed(true); }, []);
  if (!src || failed) return <span className="house-name">{name}</span>;
  return <img ref={ref} src={src} alt={name} className={className} onError={() => setFailed(true)} />;
}
