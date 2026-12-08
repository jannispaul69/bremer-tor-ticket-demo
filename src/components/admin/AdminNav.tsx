"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Drawer } from "vaul";
import {
  Armchair, BellRing, GlassWater, Crown, RefreshCw, CalendarDays, Mail, ChartNoAxesColumn, Wine, DoorOpen, Gift, Images, Link2, LogOut, Menu, PartyPopper, Receipt, ScanLine, Sparkles, Store, Wallet, UsersRound, UserRoundCog, X,
  type LucideIcon,
} from "lucide-react";

import type { Perm } from "@/lib/roles";

const LINKS: { href: string; label: string; short?: string; Icon: LucideIcon; perm: Perm }[] = [
  { href: "/admin", label: "Übersicht", Icon: ChartNoAxesColumn, perm: "dashboard" },
  { href: "/admin/veranstaltungen", label: "Veranstaltungen", short: "Events", Icon: CalendarDays, perm: "events" },
  { href: "/admin/bestellungen", label: "Bestellungen", Icon: Receipt, perm: "orders" },
  { href: "/admin/kunden", label: "Kunden", Icon: UsersRound, perm: "customers" },
  { href: "/admin/einlass", label: "Einlass-Auswertung", short: "Einlass", Icon: DoorOpen, perm: "entry.report" },
  { href: "/admin/gutscheine", label: "Gutscheine & Rabatte", Icon: Gift, perm: "vouchers" },
  { href: "/admin/extras", label: "Extras (Upsells)", Icon: Sparkles, perm: "addons" },
  { href: "/admin/galerie", label: "Bildergalerie", Icon: Images, perm: "gallery" },
  { href: "/admin/anfragen", label: "Anfragen Feiern", Icon: PartyPopper, perm: "leads" },
  { href: "/admin/tracking", label: "Tracking & Links", Icon: Link2, perm: "tracking" },
  { href: "/admin/mevnt", label: "Mevnt-Abgleich", short: "Mevnt", Icon: RefreshCw, perm: "events" },
  { href: "/admin/newsletter", label: "Newsletter & Mails", short: "Mails", Icon: Mail, perm: "newsletter" },
  { href: "/admin/vip", label: "VIP-Service", Icon: Wine, perm: "vip.manage" },
  { href: "/admin/tische", label: "Tischreservierungen", short: "Tische", Icon: Armchair, perm: "tables" },
  { href: "/admin/lounges", label: "VIP-Lounges", short: "Lounges", Icon: Crown, perm: "tables" },
  { href: "/admin/team", label: "Team & Bereiche", Icon: UserRoundCog, perm: "team" },
  { href: "/admin/kasse", label: "Kassenschichten", short: "Kasse", Icon: Wallet, perm: "pos.manage" },
  { href: "/kasse", label: "Abendkasse öffnen", short: "Kasse", Icon: Store, perm: "pos" },
  { href: "/einlass", label: "Scanner öffnen", short: "Scanner", Icon: ScanLine, perm: "scan" },
  { href: "/vip", label: "VIP-App öffnen", short: "VIP", Icon: BellRing, perm: "vip.serve" },
  { href: "/admin/freigetraenk", label: "Freigetränk einlösen", short: "Getränk", Icon: GlassWater, perm: "drinks" },
];
// Auf dem Handy direkt in der Leiste unten, der Rest unter „Mehr“
const TAB = ["/admin", "/admin/veranstaltungen", "/admin/bestellungen", "/einlass"];

function useNav(perms: Perm[]) {
  const path = usePathname();
  const b = useSearchParams().get("bereich");
  const links = LINKS.filter((l) => perms.includes(l.perm));
  const isOn = (href: string) => (href === "/admin" ? path === "/admin" : path.startsWith(href));
  const to = (href: string) => (b && href.startsWith("/admin") ? `${href}?bereich=${b}` : href);
  return { path, links, isOn, to };
}

export function AdminNav({ perms }: { perms: Perm[] }) {
  const { links, isOn, to } = useNav(perms);
  return (
    <nav className="side" aria-label="Verwaltung">
      {links.map(({ href, label, Icon }) => (
        <Link key={href} href={to(href)} className={isOn(href) ? "on" : ""}><Icon size={17} strokeWidth={1.9} />{label}</Link>
      ))}
    </nav>
  );
}

/** Handy: Leiste unten mit den wichtigsten Seiten, alles weitere in einem Menü, das von unten hochfährt. */
export function AdminTabBar({ perms, who, scopeText }: { perms: Perm[]; who: string; scopeText: string }) {
  const { path, links, isOn, to } = useNav(perms);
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
              <Link href="/" className="btn grow no-app">Zum Shop</Link>
              <form action="/auth/logout" method="post" className="grow" style={{ display: "flex" }}><button className="btn grow"><LogOut size={16} />Abmelden</button></form>
            </div>
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>
    </nav>
  );
}
