import { test } from "node:test";
import assert from "node:assert/strict";
import { checkDigit, checkDigitOk } from "./ticketno.ts";
import { fromLocalInput, toLocalInput, slugify, centsFromInput } from "./format.ts";

test("Prüfziffer wie in der Datenbank (BT-1231-00001 -> 8)", () => {
  assert.equal(checkDigit("BT-1231-00001"), 8);
  assert.ok(checkDigitOk("BT-1231-00001-8"));
  assert.ok(checkDigitOk("BTE-1212-00001-7"));
  assert.ok(!checkDigitOk("BT-1231-00001-9"));
});

test("Ortszeit Berlin <-> ISO, Winter- und Sommerzeit", () => {
  assert.equal(fromLocalInput("2026-12-31T18:00"), "2026-12-31T17:00:00.000Z");
  assert.equal(fromLocalInput("2027-07-17T20:00"), "2027-07-17T18:00:00.000Z");
  assert.equal(toLocalInput("2026-12-31T17:00:00.000Z"), "2026-12-31T18:00");
});

test("Hilfsfunktionen", () => {
  assert.equal(slugify("Kohlfahrt im Januar – Grünkohl & Spaß"), "kohlfahrt-im-januar-gruenkohl-spass");
  assert.equal(centsFromInput("67,50"), 6750);
  assert.equal(centsFromInput("1.234,5"), 123450);
});
