import { siteUrl } from "./mode";

/** Verkäufer und Kontakt für den Widerruf. Beide Firmen haben dieselbe Anschrift. */
export const WITHDRAWAL_CONTACT = "Bremer Tor Gefken GmbH, Luxemburger Weg 2a, 28816 Stuhr, Telefon 0421 806780, E-Mail info@bremer-tor.de";

/** Widerrufsbelehrung für Gutscheine nach dem amtlichen Muster (Anlage 1 zu Art. 246a § 1 Abs. 2 Satz 2 EGBGB, Fassung ab 19.06.2026). */
export const WITHDRAWAL_TEXT: { title?: string; text: string }[] = [
  { title: "Widerrufsrecht", text: "Sie haben das Recht, binnen vierzehn Tagen ohne Angabe von Gründen diesen Vertrag zu widerrufen." },
  { text: "Die Widerrufsfrist beträgt vierzehn Tage ab dem Tag des Vertragsabschlusses. Bei Gutscheinkarten, die wir per Post schicken, beträgt sie vierzehn Tage ab dem Tag, an dem Sie oder ein von Ihnen benannter Dritter, der nicht der Beförderer ist, die Karte in Besitz genommen haben bzw. hat." },
  { text: `Um Ihr Widerrufsrecht auszuüben, müssen Sie uns (${WITHDRAWAL_CONTACT}) mittels einer eindeutigen Erklärung (z. B. ein mit der Post versandter Brief oder eine E-Mail) über Ihren Entschluss, diesen Vertrag zu widerrufen, informieren. Sie können dafür das beigefügte Muster-Widerrufsformular verwenden, das jedoch nicht vorgeschrieben ist.` },
  { text: "Sie können Ihr Widerrufsrecht auch online unter {url} ausüben. Wenn Sie diese Online-Funktion nutzen, übermitteln wir Ihnen unverzüglich auf einem dauerhaften Datenträger (z. B. per E-Mail) eine Eingangsbestätigung mit dem Inhalt der Widerrufserklärung sowie dem Datum und der Uhrzeit ihres Eingangs." },
  { text: "Zur Wahrung der Widerrufsfrist reicht es aus, dass Sie die Mitteilung über die Ausübung des Widerrufsrechts vor Ablauf der Widerrufsfrist absenden." },
  { title: "Folgen des Widerrufs", text: "Wenn Sie diesen Vertrag widerrufen, haben wir Ihnen alle Zahlungen, die wir von Ihnen erhalten haben, einschließlich der Lieferkosten (mit Ausnahme der zusätzlichen Kosten, die sich daraus ergeben, dass Sie eine andere Art der Lieferung als die von uns angebotene, günstigste Standardlieferung gewählt haben), unverzüglich und spätestens binnen vierzehn Tagen ab dem Tag zurückzuzahlen, an dem die Mitteilung über Ihren Widerruf dieses Vertrags bei uns eingegangen ist. Für diese Rückzahlung verwenden wir dasselbe Zahlungsmittel, das Sie bei der ursprünglichen Transaktion eingesetzt haben, es sei denn, mit Ihnen wurde ausdrücklich etwas anderes vereinbart; in keinem Fall werden Ihnen wegen dieser Rückzahlung Entgelte berechnet." },
];
export const withdrawalUrl = () => `${siteUrl()}/widerruf`;
export const withdrawalParagraphs = () => WITHDRAWAL_TEXT.map((p) => ({ ...p, text: p.text.replace("{url}", withdrawalUrl()) }));

export const WITHDRAWAL_FORM = [
  `An ${WITHDRAWAL_CONTACT}:`,
  "Hiermit widerrufe(n) ich/wir (*) den von mir/uns (*) abgeschlossenen Vertrag über den Kauf der folgenden Waren (*)/die Erbringung der folgenden Dienstleistung (*)",
  "Bestellt am (*)/erhalten am (*)", "Name des/der Verbraucher(s)", "Anschrift des/der Verbraucher(s)", "Unterschrift des/der Verbraucher(s) (nur bei Mitteilung auf Papier)", "Datum", "(*) Unzutreffendes streichen.",
];

export const NO_WITHDRAWAL_TEXT = "Für Tickets, Extras und Tischreservierungen zu einem festen Termin besteht kein Widerrufsrecht (§ 312g Abs. 2 Nr. 9 BGB).";

/** Pflichtangaben für die Bestätigungsmail (§ 312f Abs. 2 BGB: Vertragsinformationen auf einem dauerhaften Datenträger). */
export function legalMailHtml(o: { seller: string | null; vouchers: boolean; dated: boolean }) {
  const p = (t: string) => `<p style="margin:0 0 8px">${t.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</p>`;
  return `<div style="margin-top:20px;padding-top:14px;border-top:1px solid #e3e4e8;color:#666;font-size:12px;line-height:1.5">
${o.seller ? p(`Verkäufer und Vertragspartner: ${o.seller}, Luxemburger Weg 2a, 28816 Stuhr.`) : ""}
${o.dated ? p(NO_WITHDRAWAL_TEXT) : ""}
${o.vouchers ? `<p style="margin:12px 0 6px"><b>Widerrufsbelehrung für Gutscheine</b></p>${withdrawalParagraphs().map((x) => (x.title ? `<p style="margin:0 0 4px"><b>${x.title}</b></p>` : "") + p(x.text)).join("")}<p style="margin:12px 0 6px"><b>Muster-Widerrufsformular</b></p>${WITHDRAWAL_FORM.map(p).join("")}` : ""}
<p style="margin:0">Es gelten unsere <a href="${siteUrl()}/agb" style="color:#666">AGB</a>.</p></div>`;
}
