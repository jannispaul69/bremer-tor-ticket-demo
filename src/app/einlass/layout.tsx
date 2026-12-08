import { StaffBar } from "@/components/admin/StaffBar";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <><StaffBar title="Tickets scannen" />{children}</>;
}
