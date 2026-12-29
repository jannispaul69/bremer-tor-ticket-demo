import { test } from "node:test";
import assert from "node:assert/strict";
import { allocate, computeCredit, computeInvoice } from "./invoice.ts";

test("allocate verteilt centgenau", () => {
  assert.deepEqual(allocate(100, [1, 1, 1]), [34, 33, 33]);
  assert.deepEqual(allocate(0, [5, 5]), [0, 0]);
  assert.deepEqual(allocate(10, [0, 3]), [0, 10]);
});

test("ein Steuersatz: 2 Tickets zu 11,90 €", () => {
  const r = computeInvoice([{ kind: "ticket", name: "T", quantity: 2, total_cents: 2380, vat_rate: 19 }], 0);
  assert.deepEqual([r.gross, r.net, r.tax], [2380, 2000, 380]);
});

test("Rabatt wird auf beide Steuersätze verteilt, Versand nicht rabattiert, Gutscheinkauf bleibt außen vor", () => {
  const r = computeInvoice([
    { kind: "ticket", name: "Konzert", quantity: 1, total_cents: 3000, vat_rate: 7 },
    { kind: "addon", name: "Getränk", quantity: 1, total_cents: 1000, vat_rate: 19 },
    { kind: "shipping", name: "Versand", quantity: 1, total_cents: 390, vat_rate: 19 },
    { kind: "voucher", name: "Wertgutschein", quantity: 1, total_cents: 5000, vat_rate: 19 },
  ], 400);
  assert.equal(r.gross, 3000 + 1000 + 390 - 400);
  assert.equal(r.net + r.tax, r.gross);
  assert.equal(r.rates.find((x) => x.rate === 7)!.gross, 2700);
  assert.equal(r.rates.find((x) => x.rate === 19)!.gross, 1290);
  assert.equal(r.lines.length, 3);
});

test("Paket mit gemischten Steuersätzen wird nach Einzelpreisen aufgeteilt", () => {
  const r = computeInvoice([{ kind: "package", name: "Paket", quantity: 1, total_cents: 9000, vat_rate: 7, parts: [{ label: "Eintritt", rate: 7, weight: 8000 }, { label: "Getränke", rate: 19, weight: 2000 }] }], 0);
  assert.deepEqual(r.lines.map((l) => l.gross), [7200, 1800]);
});

test("Teilstorno und Reststorno ergeben zusammen genau die Rechnung", () => {
  const inv = computeInvoice([
    { kind: "ticket", name: "A", quantity: 3, total_cents: 4997, vat_rate: 7 },
    { kind: "addon", name: "B", quantity: 1, total_cents: 1333, vat_rate: 19 },
  ], 101);
  const a = computeCredit(inv.rates, [], 777);
  assert.equal(a.gross, -777);
  const b = computeCredit(inv.rates, a.rates, 999999);
  for (const k of ["gross", "net", "tax"] as const) assert.equal(inv[k] + a[k] + b[k], 0);
});
