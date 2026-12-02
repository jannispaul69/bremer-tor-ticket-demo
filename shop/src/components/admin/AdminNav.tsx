"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

const LINKS: [string, string, ("admin" | "manager" | "scanner")[]][] = [
  ["/admin", "Übersicht", ["admin", "manager"]],
  ["/admin/veranstaltungen", "Veranstaltungen", ["admin", "manager"]],
  ["/admin/bestellungen", "Bestellungen", ["admin", "manager"]],
  ["/admin/kunden", "Kunden", ["admin", "manager"]],
  ["/admin/einlass", "Einlass-Auswertung", ["admin", "manager"]],
  ["/admin/gutscheine", "Gutscheine & Rabatte", ["admin", "manager"]],
  ["/admin/extras", "Extras (Upsells)", ["admin", "manager"]],
  ["/admin/anfragen", "Anfragen Feiern", ["admin", "manager"]],
  ["/admin/tracking", "Tracking & Links", ["admin", "manager"]],
  ["/admin/team", "Team & Bereiche", ["admin"]],
  ["/einlass", "Scanner öffnen", ["admin", "manager", "scanner"]],
];

export function AdminNav({ role }: { role: "admin" | "manager" | "scanner" }) {
  const path = usePathname();
  const sp = useSearchParams();
  const b = sp.get("bereich");
  return (
    <nav className="side" aria-label="Verwaltung">
      {LINKS.filter(([, , r]) => r.includes(role)).map(([href, label]) => {
        const on = href === "/admin" ? path === "/admin" : path.startsWith(href);
        const withArea = b && href.startsWith("/admin") ? `${href}?bereich=${b}` : href;
        return <Link key={href} href={withArea} className={on ? "on" : ""}>{label}</Link>;
      })}
    </nav>
  );
}
