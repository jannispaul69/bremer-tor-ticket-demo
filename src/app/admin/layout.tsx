import type { Metadata } from "next";
import { getStaff } from "@/lib/staff";
import { AdminShell } from "@/components/admin/AdminShell";
import { isConfigured } from "@/lib/data";
import { isDemo } from "@/lib/mode";
import { SetupNotice } from "@/components/Setup";
import "./admin.css";

export const metadata: Metadata = { title: "Verwaltung", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  if (!isConfigured()) return <SetupNotice />;
  const staff = await getStaff();
  // Login-Seite (geschützte Seiten leiten selbst um)
  if (!staff) return <div className="ad-login">{children}</div>;
  const scopeText = staff.areaIds === null ? "alle Häuser" : staff.areas.map((a) => a.name).join(", ");
  return (
    <AdminShell perms={staff.perms} who={staff.name ?? staff.email} email={staff.email} role={staff.roleText} scopeText={scopeText} demo={isDemo()}>
        {children}
    </AdminShell>
  );
}
