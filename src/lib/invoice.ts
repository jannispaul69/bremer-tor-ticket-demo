// Rechnungslogik ohne Datenbank (testbar). Alle Beträge in Cent, Shop-Preise sind Bruttopreise.

export type VatRate = 7 | 19;
export type SourceItem = {
  kind: string; name: string; quantity: number; total_cents: number; vat_rate: VatRate;
  /** Paket mit Leistungen zu verschiedenen Steuersätzen: Einzelverkaufspreise als Gewicht für die Aufteilung */
  parts?: { label: string; rate: VatRate; weight: number }[];
};
export type InvoiceLine = { name: string; quantity: number; gross: number; rate: VatRate };
export type RateSum = { rate: VatRate; gross: number; net: number; tax: number; discount: number };
export type InvoiceTotals = { lines: InvoiceLine[]; rates: RateSum[]; gross: number; net: number; tax: number; discount: number };

export type Party = { name: string; street?: string | null; zip?: string | null; city?: string | null; vat_id?: string | null };
export type Seller = Party & { street: string; zip: string; city: string; managing_director: string | null; register_court: string | null; register_no: string | null; tax_number: string | null; email: string | null; phone: string | null };
export type InvoiceData = InvoiceTotals & {
  seller: Seller; buyer: Party & { email: string | null; company: boolean };
  area: string; order_no: string; paid_on: string; service_dates: string[]; payment_method: string | null; voucher_cents: number;
  /** nur Stornorechnung */
  ref_no?: string; ref_date?: string; reason?: string; replaced?: boolean;
};

/** Betrag centgenau nach Gewichten verteilen (größter Rest zuerst). */
export function allocate(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (sum <= 0) return weights.map(() => 0);
  const raw = weights.map((w) => (total * w) / sum);
  const out = raw.map((x) => Math.floor(x + 1e-9));
  let rest = total - out.reduce((a, b) => a + b, 0);
  const order = raw.map((x, i) => ({ i, f: x - out[i] })).sort((a, b) => b.f - a.f || a.i - b.i);
  for (const { i } of order) { if (rest <= 0) break; out[i]++; rest--; }
  return out;
}

export const netOf = (gross: number, rate: number) => Math.round((gross * 100) / (100 + rate));

const rateSum = (rate: VatRate, gross: number, discount = 0): RateSum => { const net = netOf(gross, rate); return { rate, gross, net, tax: gross - net, discount }; };
const total = (rates: RateSum[]) => ({ gross: rates.reduce((a, r) => a + r.gross, 0), net: rates.reduce((a, r) => a + r.net, 0), tax: rates.reduce((a, r) => a + r.tax, 0) });

/** Rabattfähig sind nur Tickets, Pakete und Extras (wie in create_order). */
const DISCOUNTABLE = ["ticket", "package", "addon"];

/**
 * Rechnungspositionen und Steuer. Wertgutscheine gehören nicht dazu: Mehrzweck-Gutscheine sind erst bei Einlösung steuerbar
 * (§ 3 Abs. 15 UStG). Mit Gutschein bezahlte Beträge mindern den Umsatz deshalb nicht, sie sind ein Zahlungsmittel.
 */
export function computeInvoice(items: SourceItem[], discountCents: number): InvoiceTotals {
  const rows: (InvoiceLine & { disc: boolean })[] = [];
  for (const i of items) {
    if (i.kind === "voucher" || i.total_cents <= 0) continue;
    const disc = DISCOUNTABLE.includes(i.kind);
    const parts = (i.parts ?? []).filter((p) => p.weight > 0);
    if (new Set(parts.map((p) => p.rate)).size > 1) {
      const split = allocate(i.total_cents, parts.map((p) => p.weight));
      parts.forEach((p, k) => { if (split[k] > 0) rows.push({ name: `${i.name} (${p.label})`, quantity: i.quantity, gross: split[k], rate: p.rate, disc }); });
    } else rows.push({ name: i.name, quantity: i.quantity, gross: i.total_cents, rate: parts[0]?.rate ?? i.vat_rate, disc });
  }
  const perLine = allocate(discountCents, rows.map((r) => (r.disc ? r.gross : 0)));
  const rates = ([19, 7] as VatRate[]).flatMap((rate) => {
    const mine = rows.map((r, i) => ({ r, d: perLine[i] })).filter((x) => x.r.rate === rate);
    if (!mine.length) return [];
    const d = mine.reduce((a, x) => a + x.d, 0);
    return [rateSum(rate, mine.reduce((a, x) => a + x.r.gross, 0) - d, d)];
  }).filter((r) => r.gross > 0 || r.discount > 0);
  return { lines: rows.map(({ disc: _d, ...l }) => l), rates, ...total(rates), discount: rates.reduce((a, r) => a + r.discount, 0) }; // eslint-disable-line @typescript-eslint/no-unused-vars
}

/** Storno über `amount` Cent brutto: Verteilung auf die Steuersätze nach dem noch nicht stornierten Rest. Beträge im Ergebnis negativ. */
export function computeCredit(original: RateSum[], credited: RateSum[], amount: number): InvoiceTotals {
  const left = original.map((r) => {
    const c = credited.filter((x) => x.rate === r.rate);
    return { rate: r.rate, gross: r.gross + c.reduce((a, x) => a + x.gross, 0), net: r.net + c.reduce((a, x) => a + x.net, 0) };
  });
  const open = left.reduce((a, r) => a + r.gross, 0);
  const amt = Math.min(Math.max(0, amount), open);
  const split = allocate(amt, left.map((r) => r.gross));
  const rates = left.map((r, i) => {
    // Restbetrag vollständig storniert: exakt den Rest an Netto/Steuer nehmen, damit alles auf 0 aufgeht
    const net = split[i] === r.gross ? r.net : netOf(split[i], r.rate);
    return { rate: r.rate, gross: -split[i], net: -net, tax: -(split[i] - net), discount: 0 };
  }).filter((r) => r.gross < 0);
  return { lines: rates.map((r) => ({ name: `Erstattung (${r.rate} % MwSt.)`, quantity: 1, gross: r.gross, rate: r.rate })), rates, ...total(rates), discount: 0 };
}
