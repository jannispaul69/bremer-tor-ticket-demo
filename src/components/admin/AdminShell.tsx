"use client";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Drawer } from "vaul";
import { ChevronDown, ChevronRight, ExternalLink, KeyRound, LogOut, Menu, Search, Store, X } from "lucide-react";
import type { Perm } from "@/lib/roles";
import { cn } from "@/lib/utils";
import { ACTIONS, currentItem, navFor, type NavItem } from "./nav";
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

type Props = { perms: Perm[]; who: string; email: string; role: string; scopeText: string; demo: boolean; children: React.ReactNode };

/** Auf dem Handy direkt in der Leiste unten (je nach Rolle), der Rest unter „Menü“. */
const TAB_ORDER = ["/admin", "/admin/veranstaltungen", "/admin/bestellungen", "/einlass", "/kasse", "/vip", "/admin/tische", "/admin/freigetraenk"];

const initials = (s: string) => s.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((x) => x[0]?.toUpperCase()).join("");

function useNav(perms: Perm[]) {
  const path = usePathname();
  const b = useSearchParams().get("bereich");
  const groups = useMemo(() => navFor(perms), [perms]);
  const isOn = (href: string) => (href === "/admin" ? path === "/admin" : path === href || path.startsWith(href + "/"));
  // Gewählter Bereich bleibt beim Wechsel der Seite erhalten
  const to = (href: string) => (b && href.startsWith("/admin") && !href.includes("#") ? `${href}?bereich=${b}` : href);
  return { path, groups, isOn, to };
}

function NavLink({ item, on, href, onClick }: { item: NavItem; on: boolean; href: string; onClick?: () => void }) {
  const { Icon } = item;
  return (
    <Link href={href} onClick={onClick} aria-current={on ? "page" : undefined}
      className={cn("group flex items-center gap-3 rounded-lg px-3 py-2 text-[0.9rem] font-medium no-underline transition-colors",
        on ? "bg-white/10 text-white" : "text-zinc-400 hover:bg-white/5 hover:text-zinc-100")}>
      <Icon className={cn("size-[18px] shrink-0", on ? "text-white" : "text-zinc-500 group-hover:text-zinc-300")} strokeWidth={1.9} />
      <span className="truncate">{item.label}</span>
      {item.app && <ExternalLink className="ml-auto size-3.5 text-zinc-600" />}
    </Link>
  );
}

function SearchDialog({ open, setOpen, perms }: { open: boolean; setOpen: (v: boolean) => void; perms: Perm[] }) {
  const router = useRouter();
  const { groups } = useNav(perms);
  const [q, setQ] = useState("");
  const go = (href: string) => { setOpen(false); setQ(""); router.push(href); };
  const actions = ACTIONS.filter((a) => perms.includes(a.perm));
  return (
    <CommandDialog open={open} onOpenChange={setOpen} title="Suchen" description="Seite, Aufgabe oder Bestellung suchen" filter={(v, s) => (s.trim().split(/\s+/).every((w) => v.toLowerCase().includes(w.toLowerCase())) ? 1 : 0)}>
      <CommandInput placeholder="Was möchtest du tun? z. B. „scannen“, „Gutschein“ …" value={q} onValueChange={setQ} />
      <CommandList>
        <CommandEmpty>Nichts gefunden. Tipp: einfache Wörter wie „Ticket“, „Kasse“ oder „Mail“.</CommandEmpty>
        {actions.length > 0 && (
          <CommandGroup heading="Häufige Aufgaben">
            {actions.map((a) => (
              <CommandItem key={a.href} value={`${a.label} ${a.desc}`} onSelect={() => go(a.href)}>
                <a.Icon /><div className="min-w-0"><div className="font-medium">{a.label}</div><div className="truncate text-xs text-muted-foreground">{a.desc}</div></div>
              </CommandItem>
            ))}
          </CommandGroup>
        )}
        {groups.map((g) => (
          <CommandGroup key={g.title} heading={g.title}>
            {g.items.map((i) => (
              <CommandItem key={i.href} value={`${i.label} ${i.desc} ${i.keywords ?? ""}`} onSelect={() => go(i.href)}>
                <i.Icon /><div className="min-w-0"><div className="font-medium">{i.label}</div><div className="truncate text-xs text-muted-foreground">{i.desc}</div></div>
              </CommandItem>
            ))}
          </CommandGroup>
        ))}
        {q.trim().length > 1 && perms.includes("orders") && (
          <CommandGroup heading="Suchen in …" forceMount>
            <CommandItem forceMount value={`bestellung ${q}`} onSelect={() => go(`/admin/bestellungen?q=${encodeURIComponent(q.trim())}`)}><Search />Bestellungen nach „{q.trim()}“ durchsuchen</CommandItem>
            {perms.includes("customers") && <CommandItem forceMount value={`kunde ${q}`} onSelect={() => go(`/admin/kunden?q=${encodeURIComponent(q.trim())}`)}><Search />Kunden nach „{q.trim()}“ durchsuchen</CommandItem>}
          </CommandGroup>
        )}
      </CommandList>
    </CommandDialog>
  );
}

function UserMenu({ who, email, role, scopeText, dark }: { who: string; email: string; role: string; scopeText: string; dark?: boolean }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={cn("ad-bare flex w-full min-w-0 items-center gap-3 rounded-lg p-2 text-left cursor-pointer outline-none", dark ? "hover:bg-white/5" : "hover:bg-accent")}>
        <span className={cn("grid size-9 shrink-0 place-items-center rounded-full text-sm font-semibold", dark ? "bg-zinc-700 text-white" : "bg-primary text-primary-foreground")}>{initials(who)}</span>
        <span className="min-w-0 flex-1 hidden-xs">
          <span className={cn("block truncate text-sm font-medium", dark ? "text-zinc-100" : "")}>{who}</span>
          <span className={cn("block truncate text-xs", dark ? "text-zinc-500" : "text-muted-foreground")}>{role}</span>
        </span>
        <ChevronDown className={cn("size-4 shrink-0", dark ? "text-zinc-500" : "text-muted-foreground")} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel>
          <div className="font-medium">{who}</div>
          <div className="text-xs text-muted-foreground break-all">{email}</div>
          <div className="mt-1 text-xs text-muted-foreground">{role} · {scopeText}</div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild><Link href="/" className="no-app"><Store />Zum Shop</Link></DropdownMenuItem>
        <DropdownMenuItem asChild><Link href="/admin/passwort"><KeyRound />Passwort ändern</Link></DropdownMenuItem>
        <DropdownMenuItem asChild>
          <form action="/auth/logout" method="post" className="w-full"><button className="ad-bare flex w-full items-center gap-2.5 cursor-pointer"><LogOut className="size-4 text-muted-foreground" />Abmelden</button></form>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function AdminShell({ perms, who, email, role, scopeText, demo, children }: Props) {
  const { path, groups, isOn, to } = useNav(perms);
  const [search, setSearch] = useState(false);
  const [menu, setMenu] = useState(false);
  useEffect(() => { setMenu(false); }, [path]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setSearch((v) => !v); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const cur = currentItem(path);
  const flat = groups.flatMap((g) => g.items);
  const tabs = TAB_ORDER.map((h) => flat.find((i) => i.href === h)).filter((x): x is NavItem => !!x).slice(0, 4);
  const menuOn = !!cur && !tabs.some((t) => t.href === cur.href);
  const group = groups.find((g) => g.items.some((i) => i.href === cur?.href))?.title;

  return (
    <div className="ad-shell">
      {/* Seitenleiste (Computer/Tablet) */}
      <aside className="ad-sidebar">
        <Link href="/admin" className="flex items-center gap-3 px-3 pt-1 pb-4 no-underline">
          <span className="grid size-9 place-items-center rounded-lg bg-white text-[0.72rem] font-bold tracking-wide text-zinc-950">BTT</span>
          <span className="leading-tight"><span className="block text-[0.95rem] font-semibold text-white">Bremer Tor Tickets</span><span className="block text-xs text-zinc-500">Verwaltung{demo ? " · Testversion" : ""}</span></span>
        </Link>
        <button onClick={() => setSearch(true)} className="ad-bare mx-1 mb-3 flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-zinc-400 hover:bg-white/10 cursor-pointer">
          <Search className="size-4" />Suchen …<kbd className="ml-auto rounded border border-white/10 px-1.5 text-[0.68rem] text-zinc-500">Strg K</kbd>
        </button>
        <nav aria-label="Verwaltung" className="flex-1 overflow-y-auto px-1 pb-4">
          {groups.map((g) => (
            <div key={g.title} className="mb-4">
              <div className="px-3 pb-1.5 text-[0.7rem] font-semibold uppercase tracking-wider text-zinc-500">{g.title}</div>
              <div className="flex flex-col gap-0.5">{g.items.map((i) => <NavLink key={i.href} item={i} on={isOn(i.href)} href={to(i.href)} />)}</div>
            </div>
          ))}
        </nav>
        <div className="border-t border-white/10 pt-2"><UserMenu who={who} email={email} role={role} scopeText={scopeText} dark /></div>
      </aside>

      <div className="ad-main">
        {/* Kopfzeile: Ort + Suche (Handy: Marke, Suche, Profil) */}
        <header className="ad-topbar">
          <Link href="/admin" className="ad-mobile-only grid size-8 place-items-center rounded-lg bg-primary text-[0.65rem] font-bold text-primary-foreground no-underline">BTT</Link>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
              {group && <><span className="ad-desk-only">{group}</span><ChevronRight className="ad-desk-only size-3.5" /></>}
              <span className="truncate font-medium text-foreground">{cur?.label ?? "Verwaltung"}</span>
            </div>
            {cur && <div className="ad-desk-only truncate text-xs text-muted-foreground">{cur.desc}</div>}
          </div>
          <button onClick={() => setSearch(true)} aria-label="Suchen" className="ad-bare grid size-10 place-items-center rounded-lg hover:bg-accent cursor-pointer"><Search className="size-5" /></button>
          <div className="ad-mobile-only"><UserMenu who={who} email={email} role={role} scopeText={scopeText} /></div>
        </header>
        <div className="ad-content">{children}</div>
      </div>

      {/* Handy: Leiste unten */}
      <nav className="ad-tabbar" aria-label="Verwaltung">
        {tabs.map((t) => (
          <Link key={t.href} href={to(t.href)} className={cn(isOn(t.href) && "on")} aria-current={isOn(t.href) ? "page" : undefined}>
            <t.Icon className="size-[22px]" strokeWidth={1.8} /><span>{t.short ?? t.label}</span>
          </Link>
        ))}
        <Drawer.Root open={menu} onOpenChange={setMenu}>
          <Drawer.Trigger className={cn("ad-bare", menuOn && "on")}><Menu className="size-[22px]" strokeWidth={1.8} /><span>Menü</span></Drawer.Trigger>
          <Drawer.Portal>
            <Drawer.Overlay className="fixed inset-0 z-50 bg-black/50" />
            <Drawer.Content className="ad-ui ad-sheet" aria-describedby={undefined}>
              <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-zinc-300" />
              <div className="flex items-center justify-between px-1 pb-2">
                <Drawer.Title className="text-lg font-semibold">Menü</Drawer.Title>
                <Drawer.Close className="ad-bare grid size-9 place-items-center rounded-lg hover:bg-accent cursor-pointer" aria-label="Schließen"><X className="size-5" /></Drawer.Close>
              </div>
              <div className="overflow-y-auto pb-2">
                {groups.map((g) => (
                  <div key={g.title} className="mb-3">
                    <div className="px-1 pb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{g.title}</div>
                    <div className="overflow-hidden rounded-xl border bg-card">
                      {g.items.map((i) => (
                        <Link key={i.href} href={to(i.href)} className={cn("flex items-center gap-3 border-b px-3 py-3 no-underline last:border-b-0", isOn(i.href) ? "bg-accent" : "active:bg-accent")}>
                          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-secondary"><i.Icon className="size-[18px]" /></span>
                          <span className="min-w-0 flex-1"><span className="block text-[0.95rem] font-medium">{i.label}</span><span className="block text-xs leading-snug text-muted-foreground">{i.desc}</span></span>
                          <ChevronRight className="size-4 text-muted-foreground" />
                        </Link>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </Drawer.Content>
          </Drawer.Portal>
        </Drawer.Root>
      </nav>

      <SearchDialog open={search} setOpen={setSearch} perms={perms} />
    </div>
  );
}
