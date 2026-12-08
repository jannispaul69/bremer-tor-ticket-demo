import Link from "next/link";
import { ChevronLeft, LogOut } from "lucide-react";
import { getStaff } from "@/lib/staff";

/** Schmale Kopfzeile für die Arbeits-Apps (Scanner, VIP-App): statt Shop-Menü nur „Zurück“ und „Abmelden“. Bewusst dunkel für den Einsatz im Club. */
export async function StaffBar({ title }: { title: string }) {
  const staff = await getStaff();
  const back = staff?.perms.includes("dashboard") ? "/admin" : "/admin/login";
  return (
    <div className="ad-app">
      {staff && (
        <nav className="ad-app-bar" aria-label="Mitarbeiter">
          <Link href={back}><ChevronLeft size={18} />{back === "/admin" ? "Verwaltung" : "Start"}</Link>
          <b>{title}</b>
          <form action="/auth/logout" method="post"><button aria-label="Abmelden"><LogOut size={17} /><span>Abmelden</span></button></form>
        </nav>
      )}
    </div>
  );
}
