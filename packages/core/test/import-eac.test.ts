// EAC-CPF (2010 and 2.0) -> agents.csv, with the XML reader of scripts/lib/xml.mjs. The two files in fixtures/xml are invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { csvToExport, detectFormat, importXml, parseCsv, readSiteConfig, toTable } from "../src/index.ts";
import type { ImportResult } from "../src/index.ts";
// @ts-expect-error plain JavaScript beside the scripts
import { decodeXml, parseXml } from "../../../scripts/lib/xml.mjs";

const here = new URL("./fixtures/xml/", import.meta.url);
const parse = (text: string) => parseXml(decodeXml(Buffer.from(text)));
const xml = (name: string) => ({ name, root: parseXml(decodeXml(readFileSync(new URL(name, here)))) });
const agents = (r: ImportResult) => {
  const t = toTable("agents.csv", parseCsv(r.files["agents.csv"]));
  return t.rows.map((row) => Object.fromEntries(t.header.map((h, i) => [h, row[i]])));
};
const dropped = (r: ImportResult) => Object.fromEntries(r.dropped);

test("EAC-CPF 2010: name, kind, dates, history, identifier; what is left out is counted", () => {
  assert.equal(detectFormat(xml("eac-cpf-2010.xml").root), "eac-cpf");
  const r = importXml([xml("eac-cpf-2010.xml")]);
  assert.deepEqual(r.sources, [{ name: "eac-cpf-2010.xml", format: "eac-cpf", records: 0, agents: 1 }]);
  const [a] = agents(r);
  assert.equal(a.name, "山田 太郎"); // the authorized form; surname and forename parts, CJK: joined by a space
  assert.equal(a.kind, "person");
  assert.equal(a.dates, "1850年3月2日-1921年");
  assert.equal(a.authority_uri, "https://example.org/authority/0001");
  assert.match(a.description, /^架空町の町長。\n\n1850年に架空町に生まれ/);
  assert.match(a.description, /1890年: 町長に就任\n1905年: 町長を退任$/); // chronList rows
  const d = dropped(r);
  assert.equal(d["nameEntry (another form of the name)"], 2);
  assert.equal(d["entityId/identityId (not an http address, or a second one)"], 1);
  assert.equal(d["relations/cpfRelation"], 1);
  assert.equal(d["relations/resourceRelation"], 1);
  assert.equal(d["description/occupations"], 1);
  assert.equal(d["description/places"], 1);
  assert.equal(r.files["records.csv"].split("\n").filter(Boolean).length, 1); // header only
  assert.equal(r.counts.records, 0);
  assert.equal(r.counts.agents, 1);
});

test("EAC-CPF 2.0: <eac>, entityType/@value, nameEntry/@status, several descriptions in multipleIdentities", () => {
  const r = importXml([xml("eac-2.xml")]);
  assert.equal(r.sources[0].agents, 2);
  const [org, fam] = agents(r);
  assert.deepEqual([org.name, org.kind, org.dates, org.authority_uri], ["架空町役場", "corporate", "1889年", "https://example.org/authority/0002"]);
  assert.equal(org.description, "町村制の施行により1889年に置かれた。");
  assert.deepEqual([fam.name, fam.kind, fam.dates, fam.description, fam.authority_uri], ["佐藤家", "family", "", "", ""]);
  assert.equal(dropped(r)["nameEntry (another form of the name)"], 1); // "Town Office"
});

test("agents written by the importer pass the site converter", () => {
  const r = importXml([xml("eac-cpf-2010.xml"), xml("eac-2.xml")]);
  const t = (n: string) => (r.files[n] ? toTable(n, parseCsv(r.files[n])) : null);
  const site = readSiteConfig(r.files["site.yml"]);
  assert.deepEqual(site.errors, []);
  assert.equal(site.site.language, "ja"); // from the agents' text: there are no records
  assert.equal(site.site.agency, "架空町文書館");
  const c = csvToExport({ records: t("records.csv")!, agents: t("agents.csv"), site: site.site });
  assert.deepEqual(c.errors, []);
  // An agent no record names is not in the export; the importer says so.
  assert.equal(c.data.agents.length, 0);
  assert.ok(r.warnings.some((w) => /^3 agents are not named by any record/.test(w)));
});

test("with an EAD file: the same name is one agent, and the EAC-CPF fills what the EAD left empty", () => {
  const ead = { name: "a.xml", root: parse(`<?xml version="1.0" encoding="UTF-8"?><ead><eadheader><eadid>x</eadid></eadheader><archdesc level="collection"><did><unittitle>町長日記</unittitle><origination><persname>山田 太郎</persname></origination></did></archdesc></ead>`) };
  const r = importXml([ead, xml("eac-cpf-2010.xml")]);
  assert.equal(r.counts.agents, 1);
  const [a] = agents(r);
  assert.deepEqual([a.name, a.kind, a.dates, a.authority_uri], ["山田 太郎", "person", "1850年3月2日-1921年", "https://example.org/authority/0001"]);
  const t = toTable("records.csv", parseCsv(r.files["records.csv"]));
  assert.equal(t.rows[0][t.header.indexOf("creator")], "山田 太郎");
});

test("EAC-CPF edge cases: no name, no agent, an open date range, an unknown entity type", () => {
  const body = (identity: string, extra = "") => `<eac-cpf xmlns="urn:isbn:1-931666-33-4"><control><recordId>x</recordId></control><cpfDescription><identity>${identity}</identity>${extra}</cpfDescription></eac-cpf>`;
  const none = importXml([{ name: "n.xml", root: parse(body("<entityType>person</entityType>")) }]);
  assert.equal(none.counts.agents, 0);
  assert.ok(!none.files["agents.csv"]);
  assert.ok(none.warnings.some((w) => /no agent could be read/.test(w)));
  assert.equal(dropped(none)["cpfDescription without a name"], 1);
  const open = importXml([{ name: "o.xml", root: parse(body("<entityType>software</entityType><nameEntry><part>Smith</part><part>John</part></nameEntry>", `<description><existDates><dateRange><fromDate standardDate="1900"/><toDate/></dateRange></existDates></description>`)) }]);
  const [a] = agents(open);
  assert.deepEqual([a.name, a.kind, a.dates], ["Smith, John", "", "1900-"]);
  assert.equal(Object.keys(dropped(open)).filter((k) => /^entityType/.test(k)).length, 1);
});

test("a root that is neither EAD, EAC-CPF nor MARCXML is still refused", () => {
  assert.throws(() => importXml([{ name: "m.xml", root: parse("<mets/>") }]), /not EAD, EAC-CPF or MARCXML/);
});
