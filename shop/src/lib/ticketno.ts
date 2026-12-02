// Ticketnummer: <Präfix>-<MMTT>-<laufende Nummer 5-stellig>-<Prüfziffer>, z. B. BT-1231-00042-6
// Prüfziffer = Quersumme aller Ziffern mod 10 (identisch mit public.ticket_check_digit in der Datenbank).
export function checkDigit(base: string) {
  return base.replace(/\D/g, "").split("").reduce((s, c) => s + Number(c), 0) % 10;
}

export function checkDigitOk(no: string) {
  const i = no.lastIndexOf("-");
  if (i < 0) return false;
  return checkDigit(no.slice(0, i)) === Number(no.slice(i + 1));
}
