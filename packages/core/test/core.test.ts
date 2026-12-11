import { test } from "node:test";
import assert from "node:assert/strict";
import { normaliseDatePart, parseDateRange, toEad3, escapeXml } from "../src/index.ts";
import type { ArchivalRecord } from "../src/index.ts";

test("normaliseDatePart drops unknown parts", () => {
  assert.equal(normaliseDatePart("1909"), "1909");
  assert.equal(normaliseDatePart("1886-08"), "1886-08");
  assert.equal(normaliseDatePart("1895-99-99"), "1895");
  assert.equal(normaliseDatePart("1922-03-99"), "1922-03");
  assert.equal(normaliseDatePart("19220399"), "1922-03");
  assert.equal(normaliseDatePart("9999-99-99"), null);
  assert.equal(normaliseDatePart("99999999"), null);
  assert.equal(normaliseDatePart("明治42年"), null);
});

test("parseDateRange handles intervals", () => {
  assert.deepEqual(parseDateRange("1886-08/1975-03"), { begin: "1886-08", end: "1975-03" });
  assert.deepEqual(parseDateRange("1914"), { begin: "1914", end: "1914" });
  assert.deepEqual(parseDateRange(null), { begin: null, end: null });
});

const rec = (o: Partial<ArchivalRecord> & { id: number; title: string }): ArchivalRecord => ({
  parent_id: null, root_id: null, position: 0, level: "item", identifier: null,
  date_expression: null, date_begin: null, date_end: null, extent: null, creator_note: null,
  scope_content: null, arrangement: null, access_conditions: null, reproduction_conditions: null,
  custodial_history: null, notes: null, published: 1, created_at: "", updated_at: "", ...o,
});

test("toEad3 nests components in position order and escapes text", () => {
  const xml = toEad3({
    rootId: 1,
    agencyName: "Test",
    generatedAt: "2026-12-09T00:00:00Z",
    records: [
      rec({ id: 1, title: "Album & photos", level: "fonds", root_id: 1 }),
      rec({ id: 3, title: "Second", parent_id: 1, root_id: 1, position: 2 }),
      rec({ id: 2, title: "First <1>", parent_id: 1, root_id: 1, position: 1, date_begin: "1909", date_end: "1909", date_expression: "1909" }),
    ],
  });
  assert.match(xml, /<titleproper>Album &amp; photos<\/titleproper>/);
  assert.ok(xml.indexOf("First &lt;1&gt;") < xml.indexOf("Second"));
  assert.match(xml, /<unitdate normal="1909">1909<\/unitdate>/);
  assert.equal(escapeXml(`"'`), "&quot;&apos;");
});
