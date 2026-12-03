"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, Gift, PartyPopper, ShoppingBag, UserRound } from "lucide-react";
import { cartCount, useCart } from "@/lib/cart";

// Navigation unten auf dem Handy, wie in einer App
export function TabBar() {
  const path = usePathname();
  const cart = useCart();
  const n = cartCount(cart) || cart.items.length;
  if (path.startsWith("/admin") || path.startsWith("/einlass") || path.startsWith("/kasse")) return null;
  const on = (p: string) => (p === "/" ? path === "/" || path.startsWith("/veranstaltung") || path.startsWith("/haus") : path.startsWith(p));
  const items = [
    { href: "/", label: "Events", Icon: CalendarDays },
    { href: "/gutscheine", label: "Gutscheine", Icon: Gift },
    { href: "/feiern", label: "Feiern", Icon: PartyPopper },
    { href: "/konto", label: "Konto", Icon: UserRound },
    { href: "/warenkorb", label: "Warenkorb", Icon: ShoppingBag },
  ];
  return (
    <nav className="tabbar" aria-label="Navigation">
      {items.map(({ href, label, Icon }) => (
        <Link key={href} href={href} className={on(href) ? "on" : ""} aria-current={on(href) ? "page" : undefined}>
          <span className="tb-ico"><Icon size={22} strokeWidth={1.8} />{href === "/warenkorb" && n > 0 && <b className="tb-badge">{n}</b>}</span>
          <span>{label}</span>
        </Link>
      ))}
    </nav>
  );
}
