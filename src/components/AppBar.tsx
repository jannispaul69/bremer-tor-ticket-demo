"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { GlassWater, House, LogOut } from "lucide-react";

// Kopfleiste nur in der Mitarbeiter-App, auf Arbeitsseiten außerhalb der Verwaltung (Scanner, Kasse, VIP, Freigetränk).
// Die Verwaltung hat ihre eigene Navigation.
export function AppBar() {
  const path = usePathname();
  const [app, setApp] = useState(false);
  useEffect(() => { setApp(document.documentElement.hasAttribute("data-app")); }, []);
  if (!app || path.startsWith("/admin")) return null;
  return (
    <nav className="appbar" aria-label="App">
      {/* /admin/login leitet Angemeldete zur Startseite ihrer Rolle */}
      <Link href="/admin/login"><House size={18} />Start</Link>
      <Link href="/admin/freigetraenk"><GlassWater size={18} />Freigetränk</Link>
      <form action="/auth/logout" method="post"><button><LogOut size={18} />Abmelden</button></form>
    </nav>
  );
}
