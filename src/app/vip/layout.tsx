import { StaffBar } from "@/components/admin/StaffBar";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <><StaffBar title="VIP-App" />{children}</>;
}
