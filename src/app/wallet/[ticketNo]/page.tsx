import { notFound, redirect } from "next/navigation";

export const dynamic = "force-dynamic";

// Früher stand hier die Wallet-Vorschau der Testversion. Alte Links führen jetzt zu den Tickets der Bestellung.
export default async function OldWalletPreview({ searchParams }: { searchParams: Promise<{ o?: string; t?: string }> }) {
  const { o, t } = await searchParams;
  if (!o || !t || !/^[0-9a-f-]{36}$/.test(o)) notFound();
  redirect(`/bestellung/${o}?t=${encodeURIComponent(t)}`);
}
