// The list notes `bibliography` and `index`: CSV reading, the EAD3 export, the EAD importers (2002 and EAD3), the round trip.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  bibliographyList, csvToExport, exportToAspaceBulk, exportToCsv, formatIndexLine, importXml, indexEntries, parseCsv, readSiteConfig, toEad3, toTable,
} from "../src/index.ts";
import type { ImportResult } from "../src/index.ts";
// @ts-expect-error plain JavaScript beside the scripts
import { decodeXml, parseXml } from "../../../scripts/lib/xml.mjs";

const NOW = "2026-01-01T00:00:00Z";
const build = (csv: string) => csvToExport({ records: toTable("records.csv", parseCsv(csv)), site: readSiteConfig("name: T\n").site }, { now: NOW });
const ead3 = (data: ReturnType<typeof build>["data"]) => toEad3({ records: data.records, rootId: data.records.find((r) => r.parent_id == null)!.id, agencyName: "A", generatedAt: NOW });

test("indexEntries: term, references, the escaped pipe, a line without a reference", () => {
  assert.deepEqual(indexEntries("山田 太郎 | 箱3; 箱4\nKyoto\nA \\| B | p. 12\n\n | 7"), [
    { term: "山田 太郎", refs: ["箱3", "箱4"] },
    { term: "Kyoto", refs: [] },
    { term: "A | B", refs: ["p. 12"] },
  ]);
  assert.deepEqual(indexEntries(null), []);
  assert.deepEqual(bibliographyList("a\r\n\r\n b \n"), ["a", "b"]);
  // The writer and the reader are inverses, also for text with "|" and ";".
  for (const [t, r] of [["A | B", ["x | y", "z"]], ["Plain", []], ["日本語", ["第1巻"]]] as const) {
    assert.deepEqual(indexEntries(formatIndexLine(t, [...r])), [{ term: t, refs: [...r] }]);
  }
});

const CSV = [
  "id,level,identifier,title,bibliography,index,parent_id",
  'R,collection,R,Papers,,,',
  // A cell with line breaks, as Excel writes it with Alt+Enter.
  'R-1,file,R-1,Letters,"Smith 1999, Letters of a town.\n田中『町の記録』1980 年","Smith, John | Box 1; Box 2\nKyoto\n山田 太郎 | 第3冊",R',
  "R-2,file,R-2,Maps,,,R",
].join("\n");

test("CSV: both columns are read; a record without them has no such keys; a line with no term is an error", () => {
  const r = build(CSV);
  assert.deepEqual(r.errors, []);
  const f = r.data.records.find((x) => x.identifier === "R-1")!;
  assert.equal(f.bibliography, "Smith 1999, Letters of a town.\n田中『町の記録』1980 年");
  assert.equal(indexEntries(f.index).length, 3);
  const plain = r.data.records.find((x) => x.identifier === "R-2")!;
  assert.ok(!("bibliography" in plain) && !("index" in plain));
  const bad = build("id,level,title,index\nR,collection,T,| 12\n");
  assert.match(bad.errors.join("\n"), /column index: "\| 12" has no term/);
});

test("EAD3 export: <bibliography> with <bibref>, <index> with <indexentry>; nothing for a record without them", () => {
  const xml = ead3(build(CSV).data);
  assert.match(xml, /<bibliography>\n\s+<bibref>Smith 1999, Letters of a town\.<\/bibref>\n\s+<bibref>田中『町の記録』1980 年<\/bibref>/);
  assert.match(xml, /<indexentry><name><part>Smith, John<\/part><\/name><ptrgrp><ref>Box 1<\/ref><ref>Box 2<\/ref><\/ptrgrp><\/indexentry>/);
  assert.match(xml, /<indexentry><name><part>Kyoto<\/part><\/name><\/indexentry>/);
  assert.match(xml, /<indexentry><name><part>山田 太郎<\/part><\/name><ref>第3冊<\/ref><\/indexentry>/);
  const none = ead3(build("id,level,title\nR,collection,T\n").data);
  assert.ok(!/<index>|<bibliography>/.test(none));
});

test("CSV round trip: exportToCsv writes the two columns back", () => {
  const data = build(CSV).data;
  const out = exportToCsv(data).files["records.csv"];
  const again = build(out).data;
  const f = (d: typeof data) => d.records.find((x) => x.identifier === "R-1")!;
  assert.equal(f(again).index, f(data).index);
  assert.equal(f(again).bibliography, f(data).bibliography);
  assert.ok(!/bibliography|index/.test(exportToCsv(build("id,level,title\nR,collection,T\n").data).files["records.csv"].split("\n")[0]));
});

test("ArchivesSpace sheet: the bibliography joins n_bibliography; the index is reported as not carried", () => {
  const b = exportToAspaceBulk(build(CSV).data, { rootId: build(CSV).data.records[0].id } as never);
  const header = parseCsv(b.csv)[0];
  const row = parseCsv(b.csv).find((x) => x.includes("Letters"))!;
  assert.match(row[header.indexOf("n_bibliography")], /Smith 1999/);
  assert.ok(!header.includes("n_index"));
  assert.match(b.problems.join("\n"), /1 rows have an index/);
});

const importText = (name: string, text: string): ImportResult => importXml([{ name, root: parseXml(decodeXml(Buffer.from(text))) }]);
const row = (r: ImportResult, i: number) => {
  const t = toTable("records.csv", parseCsv(r.files["records.csv"]));
  return Object.fromEntries(t.header.map((h, k) => [h, t.rows[i][k]]));
};

test("EAD 2002 importer: bibref, list items, a paragraph, index entries with sub-entries, ptrgrp, an unsupported child", () => {
  const r = importText("a.xml", `<?xml version="1.0" encoding="UTF-8"?><ead><eadheader><eadid>x</eadid><filedesc><titlestmt><titleproper>T</titleproper></titlestmt></filedesc></eadheader>
<archdesc level="collection"><did><unittitle>町の文書</unittitle></did>
<bibliography><head>Sources</head><p>See also the catalogue.</p><bibref>田中『町の記録』1980</bibref><archref>Council minutes, Box 4</archref>
<list><item>Item one</item></list></bibliography>
<index><head>Index</head><indexentry><persname>Smith, John</persname><ref target="a">Box 1</ref></indexentry>
<indexentry><corpname>町会</corpname><ptrgrp><ref>箱1</ref><ref>箱2</ref></ptrgrp><indexentry><subject>会議</subject><ref>箱3</ref></indexentry></indexentry>
<indexentry><name>A | B</name><ref>p. 1; 2</ref><note><p>x</p></note></indexentry></index></archdesc></ead>`);
  const top = row(r, 0);
  assert.equal(top.bibliography, "田中『町の記録』1980\nCouncil minutes, Box 4\nItem one");
  assert.equal(top.publication_note, "See also the catalogue.");
  assert.deepEqual(indexEntries(top.index), [
    { term: "Smith, John", refs: ["Box 1"] },
    { term: "町会", refs: ["箱1", "箱2"] },
    { term: "町会 -- 会議", refs: ["箱3"] },
    { term: "A | B", refs: ["p. 1, 2"] },
  ]);
  const d = Object.fromEntries(r.dropped);
  assert.equal(d["indexentry/note"], 1);
  assert.ok(r.warnings.some((w) => /sub-entries/.test(w)));
  assert.ok(!("bibliography" in d) && !("index" in d), JSON.stringify(d));
});

test("EAD3 importer reads the export of this program back (index and bibliography survive)", () => {
  const xml = ead3(build(CSV).data);
  const r = importText("b.xml", xml);
  const f = [0, 1, 2].map((i) => row(r, i)).find((x) => x.title === "Letters")!;
  assert.deepEqual(bibliographyList(f.bibliography), bibliographyList(build(CSV).data.records.find((x) => x.identifier === "R-1")!.bibliography));
  assert.deepEqual(indexEntries(f.index), indexEntries(build(CSV).data.records.find((x) => x.identifier === "R-1")!.index));
  assert.ok(!("index" in Object.fromEntries(r.dropped)));
});

test("EAD without them: no new columns in the result", () => {
  const r = importText("c.xml", `<ead xmlns="http://ead3.archivists.org/schema/"><control><recordid>x</recordid></control><archdesc level="collection"><did><unittitle>T</unittitle></did><bibliography><p>Only text.</p></bibliography></archdesc></ead>`);
  const t = toTable("records.csv", parseCsv(r.files["records.csv"]));
  assert.ok(!t.header.includes("bibliography") && !t.header.includes("index"));
  assert.equal(row(r, 0).publication_note, "Only text.");
});
