import Link from "next/link";
import type { StaffCtx } from "@/lib/staff";

/** Umschalter Gesamt / je Bereich. Hängt ?bereich=slug an die aktuelle Seite, weitere Parameter bleiben erhalten. */
export function AreaFilter({ staff, path, current, extra = {} }: { staff: StaffCtx; path: string; current?: string; extra?: Record<string, string | undefined> }) {
  const href = (slug?: string) => {
    const p = new URLSearchParams();
    Object.entries(extra).forEach(([k, v]) => v && p.set(k, v));
    if (slug) p.set("bereich", slug);
    const s = p.toString();
    return s ? `${path}?${s}` : path;
  };
  if (staff.areas.length <= 1) return null;
  return (
    <div className="filters scroll" aria-label="Bereich">
      <Link href={href()} className={!current || current === "alle" ? "on" : ""}>Alle Häuser</Link>
      {staff.areas.map((a) => (
        <Link key={a.id} href={href(a.slug)} className={current === a.slug ? "on" : ""}><i className="dot" style={{ background: a.accent }} />{a.name}</Link>
      ))}
    </div>
  );
}
