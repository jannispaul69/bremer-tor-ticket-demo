import type { Metadata } from "next";
import Link from "next/link";
import "../legal.css";
import { WithdrawalForm } from "@/components/WithdrawalForm";
import { NO_WITHDRAWAL_TEXT, WITHDRAWAL_FORM, withdrawalParagraphs } from "@/lib/legalText";

export const metadata: Metadata = { title: "Vertrag widerrufen" };

export default async function Page({ searchParams }: { searchParams: Promise<{ bestellung?: string }> }) {
  const { bestellung } = await searchParams;
  return (
    <div className="legal stack">
      <h1>Vertrag widerrufen</h1>
      <p>Gutscheine kannst du innerhalb von 14 Tagen ohne Angabe von Gründen widerrufen. {NO_WITHDRAWAL_TEXT} Fällt eine Veranstaltung aus oder wird sie verlegt, gilt <Link href="/agb#absage">Abschnitt 7 unserer AGB</Link>.</p>
      <WithdrawalForm initialContract={bestellung?.slice(0, 60)} />
      <div className="box stack" id="belehrung" style={{ gap: 8, marginTop: 20 }}>
        <h2 style={{ marginTop: 0 }}>Widerrufsbelehrung für Gutscheine</h2>
        {withdrawalParagraphs().map((p) => <div key={p.text}>{p.title && <h3>{p.title}</h3>}<p>{p.text}</p></div>)}
        <h3>Muster-Widerrufsformular</h3>
        <p>Wenn Sie den Vertrag widerrufen wollen, dann füllen Sie bitte dieses Formular aus und senden Sie es zurück.</p>
        <ul>{WITHDRAWAL_FORM.map((l) => <li key={l}>{l}</li>)}</ul>
      </div>
    </div>
  );
}
