import { allocate, netOf } from "./invoice.ts";
import type { InvoiceRow } from "./invoices";

// E-Rechnung nach EN 16931 als CII-XML (UN/CEFACT). Pflichtformat für Rechnungen an Unternehmen über 250 € brutto,
// ab 01.01.2027 für Aussteller mit mehr als 800.000 € Vorjahresumsatz, ab 01.01.2028 für alle (§ 14, § 27 Abs. 38 UStG).

const x = (s: unknown) => String(s ?? "").replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" }[c]!)).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");
const amt = (c: number) => (c / 100).toFixed(2);
const day = (iso: string) => `<udt:DateTimeString format="102">${iso.replaceAll("-", "")}</udt:DateTimeString>`;

export function invoiceXml(inv: InvoiceRow): string {
  const d = inv.data;
  const credit = inv.kind === "credit";
  const s = credit ? -1 : 1; // Gutschrift (381) weist positive Beträge aus
  // Nettobeträge je Position so verteilen, dass die Summe je Steuersatz centgenau stimmt; Rabatt steht als Abschlag auf Belegebene
  const lineNet = d.lines.map(() => 0);
  const allow: { rate: number; net: number }[] = [];
  for (const r of d.rates) {
    const idx = d.lines.flatMap((l, i) => (l.rate === r.rate ? [i] : []));
    const gross = idx.reduce((a, i) => a + d.lines[i].gross * s, 0);
    const net = r.discount > 0 ? netOf(gross, r.rate) : r.net * s;
    allocate(net, idx.map((i) => d.lines[i].gross * s)).forEach((v, k) => { lineNet[idx[k]] = v; });
    if (net !== r.net * s) allow.push({ rate: r.rate, net: net - r.net * s });
  }
  const lineTotal = lineNet.reduce((a, b) => a + b, 0);
  const allowTotal = allow.reduce((a, b) => a + b.net, 0);
  const gross = inv.gross_cents * s;
  const address = (p: { street?: string | null; zip?: string | null; city?: string | null }) =>
    `<ram:PostalTradeAddress>${p.zip ? `<ram:PostcodeCode>${x(p.zip)}</ram:PostcodeCode>` : ""}${p.street ? `<ram:LineOne>${x(p.street)}</ram:LineOne>` : ""}${p.city ? `<ram:CityName>${x(p.city)}</ram:CityName>` : ""}<ram:CountryID>DE</ram:CountryID></ram:PostalTradeAddress>`;
  const taxCat = (rate: number) => `<ram:TypeCode>VAT</ram:TypeCode><ram:CategoryCode>S</ram:CategoryCode><ram:RateApplicablePercent>${rate}.00</ram:RateApplicablePercent>`;
  const service = d.service_dates.length ? d.service_dates[d.service_dates.length - 1] : d.paid_on;
  const note = [
    d.service_dates.length ? `Leistungsdatum: ${d.service_dates.join(", ")}. Entgelt vereinnahmt am ${d.paid_on}.` : `Entgelt vereinnahmt am ${d.paid_on}.`,
    credit ? `Storno zu Rechnung ${d.ref_no}: ${d.reason ?? ""}` : "",
    d.voucher_cents > 0 ? `Davon mit Wertgutschein bezahlt: ${amt(d.voucher_cents)} EUR.` : "",
    d.seller.register_no ? `${d.seller.register_court} ${d.seller.register_no}, Geschäftsführung: ${d.seller.managing_director}` : "",
  ].filter(Boolean).join(" ");
  return `<?xml version="1.0" encoding="UTF-8"?>
<rsm:CrossIndustryInvoice xmlns:rsm="urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100" xmlns:ram="urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100" xmlns:udt="urn:un:unece:uncefact:data:standard:UnqualifiedDataType:100" xmlns:qdt="urn:un:unece:uncefact:data:standard:QualifiedDataType:100">
<rsm:ExchangedDocumentContext><ram:GuidelineSpecifiedDocumentContextParameter><ram:ID>urn:cen.eu:en16931:2017</ram:ID></ram:GuidelineSpecifiedDocumentContextParameter></rsm:ExchangedDocumentContext>
<rsm:ExchangedDocument><ram:ID>${x(inv.invoice_no)}</ram:ID><ram:TypeCode>${credit ? 381 : 380}</ram:TypeCode><ram:IssueDateTime>${day(inv.issued_on)}</ram:IssueDateTime><ram:IncludedNote><ram:Content>${x(note)}</ram:Content></ram:IncludedNote></rsm:ExchangedDocument>
<rsm:SupplyChainTradeTransaction>
${d.lines.map((l, i) => `<ram:IncludedSupplyChainTradeLineItem><ram:AssociatedDocumentLineDocument><ram:LineID>${i + 1}</ram:LineID></ram:AssociatedDocumentLineDocument><ram:SpecifiedTradeProduct><ram:Name>${x(l.name)}</ram:Name></ram:SpecifiedTradeProduct><ram:SpecifiedLineTradeAgreement><ram:NetPriceProductTradePrice><ram:ChargeAmount>${(lineNet[i] / 100 / l.quantity).toFixed(4)}</ram:ChargeAmount></ram:NetPriceProductTradePrice></ram:SpecifiedLineTradeAgreement><ram:SpecifiedLineTradeDelivery><ram:BilledQuantity unitCode="C62">${l.quantity}</ram:BilledQuantity></ram:SpecifiedLineTradeDelivery><ram:SpecifiedLineTradeSettlement><ram:ApplicableTradeTax>${taxCat(l.rate)}</ram:ApplicableTradeTax><ram:SpecifiedTradeSettlementLineMonetarySummation><ram:LineTotalAmount>${amt(lineNet[i])}</ram:LineTotalAmount></ram:SpecifiedTradeSettlementLineMonetarySummation></ram:SpecifiedLineTradeSettlement></ram:IncludedSupplyChainTradeLineItem>`).join("\n")}
<ram:ApplicableHeaderTradeAgreement><ram:SellerTradeParty><ram:Name>${x(d.seller.name)}</ram:Name>${d.seller.register_no ? `<ram:SpecifiedLegalOrganization><ram:ID>${x(d.seller.register_no)}</ram:ID></ram:SpecifiedLegalOrganization>` : ""}${address(d.seller)}${d.seller.email ? `<ram:URIUniversalCommunication><ram:URIID schemeID="EM">${x(d.seller.email)}</ram:URIID></ram:URIUniversalCommunication>` : ""}${d.seller.tax_number ? `<ram:SpecifiedTaxRegistration><ram:ID schemeID="FC">${x(d.seller.tax_number)}</ram:ID></ram:SpecifiedTaxRegistration>` : ""}${d.seller.vat_id ? `<ram:SpecifiedTaxRegistration><ram:ID schemeID="VA">${x(d.seller.vat_id)}</ram:ID></ram:SpecifiedTaxRegistration>` : ""}</ram:SellerTradeParty><ram:BuyerTradeParty><ram:Name>${x(d.buyer.name)}</ram:Name>${address(d.buyer)}${d.buyer.email ? `<ram:URIUniversalCommunication><ram:URIID schemeID="EM">${x(d.buyer.email)}</ram:URIID></ram:URIUniversalCommunication>` : ""}${d.buyer.vat_id ? `<ram:SpecifiedTaxRegistration><ram:ID schemeID="VA">${x(d.buyer.vat_id)}</ram:ID></ram:SpecifiedTaxRegistration>` : ""}</ram:BuyerTradeParty><ram:BuyerOrderReferencedDocument><ram:IssuerAssignedID>${x(d.order_no)}</ram:IssuerAssignedID></ram:BuyerOrderReferencedDocument></ram:ApplicableHeaderTradeAgreement>
<ram:ApplicableHeaderTradeDelivery><ram:ActualDeliverySupplyChainEvent><ram:OccurrenceDateTime>${day(service)}</ram:OccurrenceDateTime></ram:ActualDeliverySupplyChainEvent></ram:ApplicableHeaderTradeDelivery>
<ram:ApplicableHeaderTradeSettlement><ram:InvoiceCurrencyCode>EUR</ram:InvoiceCurrencyCode><ram:SpecifiedTradeSettlementPaymentMeans><ram:TypeCode>ZZZ</ram:TypeCode><ram:Information>${x(d.payment_method ?? "Online bezahlt")}</ram:Information></ram:SpecifiedTradeSettlementPaymentMeans>
${d.rates.map((r) => `<ram:ApplicableTradeTax><ram:CalculatedAmount>${amt(r.tax * s)}</ram:CalculatedAmount><ram:TypeCode>VAT</ram:TypeCode><ram:BasisAmount>${amt(r.net * s)}</ram:BasisAmount><ram:CategoryCode>S</ram:CategoryCode><ram:RateApplicablePercent>${r.rate}.00</ram:RateApplicablePercent></ram:ApplicableTradeTax>`).join("\n")}
${allow.map((a) => `<ram:SpecifiedTradeAllowanceCharge><ram:ChargeIndicator><udt:Indicator>false</udt:Indicator></ram:ChargeIndicator><ram:ActualAmount>${amt(a.net)}</ram:ActualAmount><ram:Reason>Rabatt</ram:Reason><ram:CategoryTradeTax>${taxCat(a.rate)}</ram:CategoryTradeTax></ram:SpecifiedTradeAllowanceCharge>`).join("\n")}
<ram:SpecifiedTradePaymentTerms><ram:Description>${credit ? "Erstattung auf das ursprüngliche Zahlungsmittel" : `Bezahlt am ${d.paid_on}`}</ram:Description></ram:SpecifiedTradePaymentTerms>
<ram:SpecifiedTradeSettlementHeaderMonetarySummation><ram:LineTotalAmount>${amt(lineTotal)}</ram:LineTotalAmount>${allowTotal ? `<ram:AllowanceTotalAmount>${amt(allowTotal)}</ram:AllowanceTotalAmount>` : ""}<ram:TaxBasisTotalAmount>${amt(inv.net_cents * s)}</ram:TaxBasisTotalAmount><ram:TaxTotalAmount currencyID="EUR">${amt(inv.tax_cents * s)}</ram:TaxTotalAmount><ram:GrandTotalAmount>${amt(gross)}</ram:GrandTotalAmount><ram:TotalPrepaidAmount>${amt(gross)}</ram:TotalPrepaidAmount><ram:DuePayableAmount>0.00</ram:DuePayableAmount></ram:SpecifiedTradeSettlementHeaderMonetarySummation>
${credit ? `<ram:InvoiceReferencedDocument><ram:IssuerAssignedID>${x(d.ref_no)}</ram:IssuerAssignedID><ram:FormattedIssueDateTime><qdt:DateTimeString format="102">${(d.ref_date ?? "").replaceAll("-", "")}</qdt:DateTimeString></ram:FormattedIssueDateTime></ram:InvoiceReferencedDocument>` : ""}
</ram:ApplicableHeaderTradeSettlement>
</rsm:SupplyChainTradeTransaction>
</rsm:CrossIndustryInvoice>`;
}
