import type { Metadata } from "next";
import { Suspense } from "react";
import { getStaff } from "@/lib/staff";
import { AdminNav, AdminTabBar } from "@/components/admin/AdminNav";
import { isConfigured } from "@/lib/data";
import { SetupNotice } from "@/components/Setup";

export const metadata: Metadata = { title: "Verwaltung", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  if (!isConfigured()) return <SetupNotice />;
  const staff = await getStaff();
  if (!staff) return <>{children}</>; // Login-Seite; geschützte Seiten leiten selbst um
  const role = ({ admin: "Admin", manager: "Bereichsleitung", scanner: "Einlass" })[staff.role];
  const scopeText = staff.areaIds === null ? "alle Bereiche" : staff.areas.map((a) => a.name).join(", ");
  return (
    <div className="admin">
      <aside className="stack admin-side">
        <div className="card pad" style={{ padding: 12 }}>
          <div className="label">Angemeldet</div>
          <div style={{ fontSize: ".85rem", wordBreak: "break-all" }}>{staff.name ?? staff.email}</div>
          <div className="dim" style={{ fontSize: ".78rem" }}>{role} · {scopeText}</div>
          <form action="/auth/logout" method="post" style={{ marginTop: 8 }}><button className="btn sm ghost">Abmelden</button></form>
        </div>
        <Suspense><AdminNav role={staff.role} /></Suspense>
      </aside>
      <div className="stack lg admin-main">{children}</div>
      <Suspense><AdminTabBar role={staff.role} who={staff.name ?? staff.email ?? role} scopeText={scopeText} /></Suspense>
    </div>
  );
}
