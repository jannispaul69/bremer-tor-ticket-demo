import type { Metadata } from "next";
import { Suspense } from "react";
import { getStaff } from "@/lib/staff";
import { AdminNav } from "@/components/admin/AdminNav";
import { isConfigured } from "@/lib/data";
import { SetupNotice } from "@/components/Setup";

export const metadata: Metadata = { title: "Verwaltung", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  if (!isConfigured()) return <SetupNotice />;
  const staff = await getStaff();
  if (!staff) return <>{children}</>; // Login-Seite; geschützte Seiten leiten selbst um
  return (
    <div className="admin">
      <div className="stack">
        <div className="card pad" style={{ padding: 12 }}>
          <div className="label">Angemeldet</div>
          <div style={{ fontSize: ".85rem", wordBreak: "break-all" }}>{staff.name ?? staff.email}</div>
          <div className="dim" style={{ fontSize: ".78rem" }}>{({ admin: "Admin", manager: "Bereichsleitung", scanner: "Einlass" })[staff.role]} · {staff.areaIds === null ? "alle Bereiche" : staff.areas.map((a) => a.name).join(", ")}</div>
          <form action="/auth/logout" method="post" style={{ marginTop: 8 }}><button className="btn sm ghost">Abmelden</button></form>
        </div>
        <Suspense><AdminNav role={staff.role} /></Suspense>
      </div>
      <div className="stack lg" style={{ minWidth: 0 }}>{children}</div>
    </div>
  );
}
