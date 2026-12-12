// MARC authority records: content, the way back through the importer (also for the combined EAC-CPF file), and the schema when at hand:
//   MARC_SCHEMA=<MARC21slim.xsd> npm test   (https://www.loc.gov/standards/marcxml/schema/MARC21slim.xsd)
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { importXml, parseCsv, toEacCpfParts, toMarcAuthorityParts, toTable, type Agent } from "../src/index.ts";
// @ts-expect-error plain JavaScript beside the scripts
import { parseXml } from "../../../scripts/lib/xml.mjs";

const agent = (id: number, kind: string, name: string, x: Partial<Agent> = {}) => ({ id, kind, name, sort_name: null, dates: null, description: null, authority_uri: null, ...x }) as Agent;
const AGENTS = [
  agent(1, "person", "Roe, Jane", { dates: "1880-1950", description: "First paragraph.\n\nSecond & last.", authority_uri: "https://example.org/a/1" }),
  agent(2, "person", "架空 太郎", { sort_name: "かくう たろう", dates: "明治時代" }),
  agent(3, "corporate", "Example Office", { dates: "1901-" }),
  agent(4, "family", "Poe family", { dates: "1700-1800" }),
  agent(5, "corporate", "架空町役場", { dates: "明治22年設置" }),
];
const NOW = "2026-01-02T00:00:00Z";
const rows = (xml: string) => {
  const r = importXml([{ name: "a.xml", root: parseXml(xml) }]);
  const t = toTable("agents.csv", parseCsv(r.files["agents.csv"]));
  return { r, rows: t.rows.map((row) => ["name", "kind", "dates", "description", "authority_uri"].map((c) => row[t.header.indexOf(c)])) };
};

test("MARC authority: fields, and fixed fields of the right length", () => {
  const [xml] = toMarcAuthorityParts({ agents: AGENTS, agencyName: "Agency", generatedAt: NOW });
  for (const m of xml.matchAll(/<leader>(.*?)<\/leader>/g)) assert.equal(m[1].length, 24);
  for (const m of xml.matchAll(/tag="008">(.*?)</g)) assert.equal(m[1].length, 40);
  assert.match(xml, /tag="100" ind1="1" ind2=" "><subfield code="a">Roe, Jane<\/subfield><subfield code="d">1880-1950</);
  assert.match(xml, /tag="100" ind1="3" ind2=" "><subfield code="a">Poe family</);
  assert.match(xml, /tag="110" ind1="2" ind2=" "><subfield code="a">Example Office<\/subfield><\/datafield>/);
  assert.match(xml, /tag="046" ind1=" " ind2=" "><subfield code="s">1901<\/subfield><subfield code="2">edtf</);
  assert.match(xml, /tag="400" ind1="1" ind2=" "><subfield code="a">かくう たろう</);
  assert.match(xml, /tag="100" ind1="1" ind2=" "><subfield code="a">架空 太郎</); // family name first, with no comma
  const [plain] = toMarcAuthorityParts({ agents: [agent(6, "person", "Jane Roe")], agencyName: "A", generatedAt: NOW });
  assert.match(plain, /tag="100" ind1="0" ind2=" "><subfield code="a">Jane Roe</);
});

test("MARC authority: round trip; an organization's dates that are not plain come back in the description", () => {
  const { r, rows: got } = rows(toMarcAuthorityParts({ agents: AGENTS, agencyName: "Agency", generatedAt: NOW })[0]);
  assert.deepEqual(got, [
    ["Roe, Jane", "person", "1880-1950", "First paragraph.\n\nSecond & last.", "https://example.org/a/1"],
    ["架空 太郎", "person", "明治時代", "", ""],
    ["Example Office", "corporate", "1901-", "", ""],
    ["Poe family", "family", "1700-1800", "", ""],
    ["架空町役場", "corporate", "", "明治22年設置", ""],
  ]);
  assert.equal(r.sources[0].agents, 5);
  assert.ok(r.warnings.some((w) => w.includes("5 agents are not named by any record")));
});

test("MARC authority: no agents, no file; parts are cut by size; a subject heading is skipped with a warning", () => {
  assert.deepEqual(toMarcAuthorityParts({ agents: [], agencyName: "A" }), []);
  assert.equal(toMarcAuthorityParts({ agents: AGENTS, agencyName: "A", generatedAt: NOW }, 100).length, 5);
  const xml = `<record xmlns="http://www.loc.gov/MARC21/slim"><leader>00000nz  a2200000n  4500</leader><datafield tag="150" ind1=" " ind2=" "><subfield code="a">Maps</subfield></datafield></record>`;
  assert.ok(importXml([{ name: "s.xml", root: parseXml(xml) }]).warnings.some((w) => w.includes("no 100, 110 or 111")));
});

test("the combined EAC-CPF file of a site with many agents is read back", () => {
  const [xml] = toEacCpfParts(AGENTS.map((a) => ({ agent: a, records: [], agencyName: "Agency", generatedAt: NOW })));
  assert.deepEqual(rows(xml).rows.map((x) => x[0]), AGENTS.map((a) => a.name));
});

const schema = process.env.MARC_SCHEMA;
test("MARC authority validates against MARC21slim.xsd", { skip: schema ? false : "set MARC_SCHEMA (MARC21slim.xsd); needs xmllint" }, () => {
  const dir = mkdtempSync(join(tmpdir(), "marc-"));
  try {
    writeFileSync(join(dir, "a.xml"), toMarcAuthorityParts({ agents: AGENTS, agencyName: "Agency", generatedAt: NOW })[0]);
    const r = spawnSync("xmllint", ["--noout", "--schema", schema!, join(dir, "a.xml")], { encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
