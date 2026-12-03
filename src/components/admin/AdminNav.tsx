"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Drawer } from "vaul";
import {
  CalendarDays, ChartNoAxesColumn, DoorOpen, Gift, Images, Link2, LogOut, Menu, PartyPopper, Receipt, ScanLine, Sparkles, UsersRound, UserRoundCog, X,
  type LucideIcon,
} from "lucide-react";

type Role = "admin" | "manager" | "scanner";
const LINKS: { href: string; label: string; short?: string; Icon: LucideIcon; roles: Role[] }[] = [
  { href: "/admin", label: "Übersicht", Icon: ChartNoAxesColumn, roles: ["admin", "manager"] },
  { href: "/admin/veranstaltungen", label: "Veranstaltungen", short: "Events", Icon: CalendarDays, roles: ["admin", "manager"] },
  { href: "/admin/bestellungen", label: "Bestellungen", Icon: Receipt, roles: ["admin", "manager"] },
  { href: "/admin/kunden", label: "Kunden", Icon: UsersRound, roles: ["admin", "manager"] },
  { href: "/admin/einlass", label: "Einlass-Auswertung", short: "Einlass", Icon: DoorOpen, roles: ["admin", "manager"] },
  { href: "/admin/gutscheine", label: "Gutscheine & Rabatte", Icon: Gift, roles: ["admin", "manager"] },
  { href: "/admin/extras", label: "Extras (Upsells)", Icon: Sparkles, roles: ["admin", "manager"] },
  { href: "/admin/galerie", label: "Bildergalerie", Icon: Images, roles: ["admin", "manager"] },
  { href: "/admin/anfragen", label: "Anfragen Feiern", Icon: PartyPopper, roles: ["admin", "manager"] },
  { href: "/admin/tracking", label: "Tracking & Links", Icon: Link2, roles: ["admin", "manager"] },
  { href: "/admin/team", label: "Team & Bereiche", Icon: UserRoundCog, roles: ["admin"] },
  { href: "/einlass", label: "Scanner öffnen", short: "Scanner", Icon: ScanLine, roles: ["admin", "manager", "scanner"] },
];
// Auf dem Handy direkt in der Leiste unten, der Rest unter „Mehr“
const TAB = ["/admin", "/admin/veranstaltungen", "/admin/bestellungen", "/einlass"];

function useNav(role: Role) {
  const path = usePathname();
  const b = useSearchParams().get("bereich");
  const links = LINKS.filter((l) => l.roles.includes(role));
  const isOn = (href: string) => (href === "/admin" ? path === "/admin" : path.startsWith(href));
  const to = (href: string) => (b && href.startsWith("/admin") ? `${href}?bereich=${b}` : href);
  return { path, links, isOn, to };
}

export function AdminNav({ role }: { role: Role }) {
  const { links, isOn, to } = useNav(role);
  return (
    <nav className="side" aria-label="Verwaltung">
      {links.map(({ href, label, Icon }) => (
        <Link key={href} href={to(href)} className={isOn(href) ? "on" : ""}><Icon size={17} strokeWidth={1.9} />{label}</Link>
      ))}
    </nav>
  );
}

/** Handy: Leiste unten mit den wichtigsten Seiten, alles weitere in einem Menü, das von unten hochfährt. */
export function AdminTabBar({ role, who, scopeText }: { role: Role; who: string; scopeText: string }) {
  const { path, links, isOn, to } = useNav(role);
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  const tabs = links.filter((l) => TAB.includes(l.href));
  const more = links.filter((l) => !TAB.includes(l.href));
  const moreOn = more.some((l) => isOn(l.href));
  return (
    <nav className="tabbar admin-tabs" aria-label="Verwaltung">
      {tabs.map(({ href, label, short, Icon }) => (
        <Link key={href} href={to(href)} className={isOn(href) ? "on" : ""} aria-current={isOn(href) ? "page" : undefined}>
          <span className="tb-ico"><Icon size={22} strokeWidth={1.8} /></span><span>{short ?? label}</span>
        </Link>
      ))}
      <Drawer.Root open={open} onOpenChange={setOpen}>
        <Drawer.Trigger className={`tb-btn ${moreOn ? "on" : ""}`}>
          <span className="tb-ico"><Menu size={22} strokeWidth={1.8} /></span><span>Mehr</span>
        </Drawer.Trigger>
        <Drawer.Portal>
          <Drawer.Overlay className="sheet-overlay" />
          <Drawer.Content className="sheet" aria-describedby={undefined}>
            <div className="sheet-handle" />
            <div className="row between" style={{ padding: "4px 4px 10px" }}>
              <div><Drawer.Title className="sheet-title">Verwaltung</Drawer.Title><div className="dim" style={{ fontSize: ".8rem" }}>{who} · {scopeText}</div></div>
              <Drawer.Close className="icon-btn" aria-label="Schließen"><X size={20} /></Drawer.Close>
            </div>
            <div className="sheet-grid">
              {more.map(({ href, label, Icon }) => (
                <Link key={href} href={to(href)} className={isOn(href) ? "on" : ""}><Icon size={20} strokeWidth={1.8} /><span>{label}</span></Link>
              ))}
            </div>
            <div className="row" style={{ marginTop: 14, gap: 8 }}>
              <Link href="/" className="btn grow">Zum Shop</Link>
              <form action="/auth/logout" method="post" className="grow" style={{ display: "flex" }}><button className="btn grow"><LogOut size={16} />Abmelden</button></form>
            </div>
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>
    </nav>
  );
}
