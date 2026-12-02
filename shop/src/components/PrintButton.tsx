"use client";
import { useEffect } from "react";

export function PrintButton({ label = "Drucken / als PDF speichern" }: { label?: string }) {
  return <button type="button" className="btn noprint" onClick={() => window.print()}>{label}</button>;
}

export function AutoRefresh({ seconds = 3 }: { seconds?: number }) {
  useEffect(() => { const t = setTimeout(() => window.location.reload(), seconds * 1000); return () => clearTimeout(t); }, [seconds]);
  return null;
}
