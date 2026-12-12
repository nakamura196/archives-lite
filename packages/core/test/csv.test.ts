// CSV entry point: reader, encodings, site.yml, validation messages, and the round trip
// export.json -> exportToCsv -> csvToExport -> the same records.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import {
  parseCsv, stringifyCsv, toTable, decodeText, readSiteConfig, parseSimpleYaml, csvToExport, exportToCsv, assignIds, googleSheetsCsvUrl,
  exportToAspaceBulk, toEad3, toMarcXml, toModsCollection, toModsCollections, toMets, toMetsParts, RECORD_OPTIONAL_COLUMNS,
} from "../src/index.ts";
import type { PublicExport, Table } from "../src/index.ts";

const fixture = new URL("../../../samples/fixture/", import.meta.url);
const read = (name: string) => readFileSync(new URL(name, fixture));
const table = (name: string, text: string): Table => toTable(name, parseCsv(text));
const fixtureInput = (recordsFile = "records.csv") => ({
  records: table("records.csv", decodeText(read(recordsFile)).text),
  agents: table("agents.csv", decodeText(read("agents.csv")).text),
  subjects: table("subjects.csv", decodeText(read("subjects.csv")).text),
  files: table("files.csv", decodeText(read("files.csv")).text),
  site: readSiteConfig(read("site.yml").toString("utf8")).site,
});
const NOW = "2026-01-01T00:00:00Z";

test("parseCsv follows RFC 4180: quotes, doubled quotes, line breaks in fields, CRLF, BOM", () => {
  const rows = parseCsv('﻿a,b,c\r\n"x, y","say ""hi""","line1\nline2"\r\n\r\n1,,3');
  assert.deepEqual(rows, [["a", "b", "c"], ["x, y", 'say "hi"', "line1\nline2"], [""], ["1", "", "3"]]);
  const t = toTable("t.csv", rows);
  assert.deepEqual(t.rowNumbers, [2, 4]); // the empty row 3 is dropped but counted
  assert.throws(() => parseCsv('a,"b'), /not closed/);
});

test("stringifyCsv round-trips through parseCsv", () => {
  const rows = [["id", "title"], ["1", 'a "quoted", text\nnext line'], ["2", " lead space"]];
  assert.deepEqual(parseCsv(stringifyCsv(rows)), rows);
});

test("decodeText detects UTF-8 (with and without BOM) and Shift_JIS", () => {
  const utf8 = read("records.csv");
  const sjis = read("records-sjis.csv");
  assert.equal(decodeText(utf8).encoding, "utf-8");
  assert.equal(decodeText(sjis).encoding, "shift_jis");
  const bom = new Uint8Array([0xef, 0xbb, 0xbf, ...utf8]);
  assert.equal(decodeText(bom).bom, true);
  assert.equal(decodeText(bom).text, decodeText(utf8).text);
  // The Shift_JIS copy reads to the same table as the UTF-8 file, except two things that are expected:
  // its line ends are CRLF (also inside quoted cells; csvToExport turns them into LF), and 〜 (U+301C)
  // comes back as ～ (U+FF5E), because Shift_JIS has one code for both and decoders map it the Windows way.
  const s = decodeText(sjis).text;
  assert.ok(s.includes("\uff5e") && !s.includes("\u301c"));
  const same = (x: string) => x.replace(/\r\n/g, "\n").replace(/\uff5e/g, "\u301c");
  assert.deepEqual(table("r", same(s)), table("r", decodeText(utf8).text));
});

test("site.yml subset: values, comments, quoted strings, roles as map or list, errors", () => {
  const y = parseSimpleYaml('# c\nname: "A # B"\nbase: archive  # trailing\nroles:\n  photographer: 撮影者\n');
  assert.deepEqual(y, { name: "A # B", base: "archive", roles: { photographer: "撮影者" } });
  const { site, errors } = readSiteConfig("name: X\nbase: archive\nroles:\n  - photographer\n  - editor\n");
  assert.deepEqual(errors, []);
  assert.equal(site.base, "/archive/");
  assert.equal(site.agency, "X");
  assert.deepEqual(Object.keys(site.roles), ["photographer", "editor"]);
  assert.match(readSiteConfig("nmae: X\n").errors[0], /unknown key "nmae"/);
  assert.match(readSiteConfig("language: fr\n").errors[0], /language/);
  assert.throws(() => parseSimpleYaml("name X\n"), /line 1/);
});

test("site.yml search_variants: pairs of a variant and its search form, into export.json", () => {
  const { site, errors } = readSiteConfig("search_variants: 髙高　嶋島 冨富\n");
  assert.deepEqual(errors, []);
  assert.equal(site.search_variants, "髙高嶋島冨富");
  assert.equal(readSiteConfig("name: X\n").site.search_variants, "");
  assert.match(readSiteConfig("search_variants: 髙\n").errors[0], /two different characters/);
  assert.match(readSiteConfig("search_variants: 高高\n").errors[0], /two different characters/);
  const out = csvToExport({ records: toTable("records.csv", parseCsv("id,parent_id,level,title\n1,,collection,髙橋家文書\n")), site });
  assert.equal(out.data.site?.searchVariants, "髙高嶋島冨富");
  const plain = csvToExport({ records: toTable("records.csv", parseCsv("id,parent_id,level,title\n1,,collection,A\n")), site: readSiteConfig("name: X\n").site });
  assert.equal("searchVariants" in (plain.data.site ?? {}), false);
});

test("site.yml hero_image: a file beside site.yml with a credit, into export.json as hero.<ext>", () => {
  const { site, errors } = readSiteConfig('hero_image: images/Top.JPEG\nhero_credit: "Photo: A (CC BY 4.0)"\nhero_credit_url: https://example.org/p\n');
  assert.deepEqual(errors, []);
  const out = csvToExport({ records: toTable("records.csv", parseCsv("id,parent_id,level,title\n1,,collection,A\n")), site });
  assert.deepEqual(out.data.site?.hero, { file: "hero.jpg", credit: "Photo: A (CC BY 4.0)", creditUrl: "https://example.org/p" });
  assert.match(readSiteConfig("hero_image: top.jpg\n").errors[0], /needs hero_credit/);
  assert.match(readSiteConfig("hero_image: top.gif\nhero_credit: x\n").errors[0], /\.jpg, \.jpeg, \.png or \.webp/);
  assert.match(readSiteConfig("hero_image: ../top.jpg\nhero_credit: x\n").errors[0], /file in the site folder/);
  assert.match(readSiteConfig("hero_image: https://x.org/a.jpg\nhero_credit: x\n").errors[0], /file in the site folder/);
  assert.match(readSiteConfig("hero_credit: x\n").errors[0], /need hero_image/);
  const plain = csvToExport({ records: toTable("records.csv", parseCsv("id,parent_id,level,title\n1,,collection,A\n")), site: readSiteConfig("name: X\n").site });
  assert.equal("hero" in (plain.data.site ?? {}), false);
});

test("assignIds keeps earlier numbers, uses free integer ids, numbers the rest", () => {
  assert.deepEqual(assignIds(["A", "7", "B"]), { "7": 7, A: 8, B: 9 });
  assert.deepEqual(assignIds(["A", "C"], { A: 3, B: 4 }), { A: 3, B: 4, C: 5 });
});

test("googleSheetsCsvUrl turns sheet links into CSV URLs", () => {
  assert.equal(
    googleSheetsCsvUrl("https://docs.google.com/spreadsheets/d/e/2PACX-abc/pubhtml?gid=5"),
    "https://docs.google.com/spreadsheets/d/e/2PACX-abc/pub?gid=5&single=true&output=csv",
  );
  assert.equal(
    googleSheetsCsvUrl("https://docs.google.com/spreadsheets/d/1AbC/edit#gid=12"),
    "https://docs.google.com/spreadsheets/d/1AbC/export?format=csv&gid=12",
  );
  assert.equal(googleSheetsCsvUrl("https://example.org/a.csv"), "https://example.org/a.csv");
});

test("the fixture converts: levels, two agent roles, unpublished branch left out, four image cases", () => {
  const r = csvToExport(fixtureInput(), { now: NOW });
  assert.deepEqual(r.errors, []);
  const d = r.data;
  assert.equal(d.records.length, 18); // 20 rows, KASO-3 unpublished hides itself and its child
  assert.ok(!d.records.some((x) => x.title.includes("個人情報")));
  assert.deepEqual([...new Set(d.records.map((x) => x.level))].sort(), ["collection", "file", "fonds", "item", "series"]);
  assert.deepEqual([...new Set(d.recordAgents.map((l) => l.role))].sort(), ["creator", "photographer"]);
  assert.deepEqual(d.site?.roleLabels.photographer, { en: "Photographer", ja: "撮影者" });
  const kinds = d.digitalObjects.map((o) => (o.r2_key ? "local" : o.iiif_manifest ? "manifest" : o.iiif_service ? "iiif_info" : "url"));
  assert.deepEqual(kinds, ["local", "local", "local", "url", "iiif_info", "manifest"]);
  assert.equal(r.localFiles.length, 3);
  // Row order is position; ids follow the row order on a first build.
  const kaso = d.records.find((x) => x.identifier === "KASO")!;
  const kids = d.records.filter((x) => x.parent_id === kaso.id).map((x) => [x.identifier, x.position]);
  assert.deepEqual(kids, [["KASO-1", 1], ["KASO-2", 2]]);
  // Free-text dates stay as display text; the bounds come from their own columns.
  assert.equal(d.records.find((x) => x.identifier === "KAMI")!.date_expression, "明治〜大正");
  assert.deepEqual(r.publicRows.records.length, 18);
  assert.deepEqual(r.publicRows.files, [0, 1]);
  // Agents and subjects only when linked to a public record; subjects not in subjects.csv are created.
  assert.equal(d.subjects.length, 7);
  assert.equal(d.agents.find((a) => a.name === "架空家")!.kind, "family");
});

const errorsOf = (csv: string, site = "roles:\n  - photographer\n") =>
  csvToExport({ records: table("records.csv", csv), site: readSiteConfig(site).site }, { now: NOW });

test("validation names the row and the column", () => {
  const head = "id,parent_id,level,title,date_begin,date_end,published\n";
  const r = errorsOf(
    head +
      "A,,fonds,Top,1950,1940,1\n" + // row 2: end before begin
      "A,,fonds,Again,,,\n" + // row 3: duplicate id
      "B,Z,file,Orphan,,,\n" + // row 4: missing parent
      "C,D,file,Loop1,,,\n" + // rows 5-6: a cycle
      "D,C,file,Loop2,,,\n" +
      "E,A,box,Unknown level,,,\n" + // row 7
      "F,A,item,Bad date,1950-13-01x,,\n" + // row 8
      "1.23E+05,A,item,Excel number,1926/4/1,,maybe\n" + // row 9: warning, Excel date warning, bad published
      "G,A,item,Serial date,18354,,\n", // row 10
  );
  const all = r.errors.join("\n");
  assert.match(all, /row 2 \(id "A"\), column date_end: 1940 is before date_begin 1950/);
  assert.match(all, /row 3 \(id "A"\), column id: same id as row 2/);
  assert.match(all, /row 4 \(id "B"\), column parent_id: no row has id "Z"/);
  assert.match(all, /parent_id makes a loop: "C" -> "D" -> "C"/);
  assert.match(all, /row 7 \(id "E"\), column level: unknown level "box"/);
  assert.match(all, /row 8 \(id "F"\), column date_begin: "1950-13-01x" is not a date/);
  assert.match(all, /row 9 .*column published: "maybe"/);
  assert.match(all, /row 10 \(id "G"\), column date_begin/);
  const warn = r.warnings.join("\n");
  assert.match(warn, /row 9 \(id "1.23E\+05"\), column id: .*scientific notation/);
  assert.match(warn, /row 9 .*date_begin: "1926\/4\/1" read as 1926-04-01/);
  assert.match(warn, /row 10 .*Excel date number/);
});

test("several dates and extents: overall span, ranges kept, EAD3 and the ArchivesSpace sheet, round trip", () => {
  const r = errorsOf(
    "id,parent_id,level,title,date,date_begin,date_end,extent,published\n" +
      "A,,fonds,Top,1900-1910; 1950,1900;1950,1910;,3 boxes; 120 photographs,1\n" + // row 2: two ranges, the second a single year
      "B,A,file,From date text,1880/1885; 1870,,,,1\n" + // row 3: ISO dates in "date" fill the ranges
      "C,A,file,Counts differ,,1900;1910;1920,1905;1915,,1\n" + // row 4: error
      "D,A,file,Reversed,,1900;1950,1910;1940,,1\n", // row 5: second range reversed
  );
  assert.match(r.errors.join("\n"), /row 4 \(id "C"\), column date_end: 2 values but date_begin has 3/);
  assert.match(r.errors.join("\n"), /row 5 \(id "D"\), column date_end: 1940 is before date_begin 1950/);
  assert.equal(r.errors.length, 2);
  const ok = errorsOf(
    "id,parent_id,level,title,date,date_begin,date_end,extent,published\n" +
      "A,,fonds,Top,1900-1910; 1950,1900;1950,1910;,3 boxes; 120 photographs,1\n" +
      "B,A,file,From date text,1880/1885; 1870,,,,1\n" +
      "E,A,file,One date,1920,,,2 冊,1\n" +
      "F,A,file,Child,,1930;1940,,1 box; 2 maps,1\n", // the sheet holds only the records under the collection
  );
  assert.deepEqual(ok.errors, []);
  const [a, b, e] = ok.data.records;
  assert.deepEqual([a.date_begin, a.date_end, a.dates], ["1900", "1950", [{ begin: "1900", end: "1910" }, { begin: "1950", end: null }]]);
  assert.deepEqual([b.date_begin, b.date_end, b.dates], ["1870", "1885", [{ begin: "1880", end: "1885" }, { begin: "1870", end: "1870" }]]);
  assert.deepEqual([e.date_begin, e.date_end, "dates" in e], ["1920", "1920", false]); // one range: as before
  const ead = toEad3({ records: ok.data.records, rootId: a.id, agencyName: "A", generatedAt: NOW });
  assert.match(ead, /<unitdate normal="1900\/1910">1900-1910<\/unitdate>\s*<unitdate normal="1950">1950<\/unitdate>/);
  assert.match(ead, /<physdesc>3 boxes<\/physdesc>\s*<physdesc>120 photographs<\/physdesc>/);
  const sheet = exportToAspaceBulk(ok.data, { rootId: a.id });
  const [codes, labels, ...lines] = parseCsv(sheet.csv);
  const cellsOf = (title: string, names: string[]) => {
    const row = lines.find((l) => l[codes.indexOf("title")] === title)!;
    return names.map((n) => row[codes.indexOf(n)]);
  };
  const dateCols = ["dates_label", "begin", "end", "date_type", "expression"];
  const second = (names: string[]) => names.map((n) => `${n}_2`);
  // The date text has as many parts as there are ranges: one part each.
  assert.deepEqual(cellsOf("From date text", dateCols), ["creation", "1880", "1885", "inclusive", "1880/1885"]);
  assert.deepEqual(cellsOf("From date text", second(dateCols)), ["creation", "1870", "", "single", "1870"]);
  assert.deepEqual(cellsOf("Child", [...dateCols, ...second(dateCols)]), ["creation", "1930", "", "single", "", "creation", "1940", "", "single", ""]);
  const extentCols = ["portion", "number", "extent_type"];
  assert.deepEqual(cellsOf("Child", [...extentCols, ...second(extentCols)]), ["part", "1", "box", "part", "2", "maps"]);
  // One date, one extent: the second groups stay empty.
  assert.deepEqual(cellsOf("One date", [...dateCols, ...second(dateCols)]), ["creation", "1920", "", "single", "1920", "", "", "", "", ""]);
  assert.deepEqual(cellsOf("One date", [...extentCols, ...second(extentCols)]), ["whole", "2", "冊", "", "", ""]);
  assert.equal(labels[codes.indexOf("begin_2")], "Date Begin (2)");
  assert.ok(!codes.includes("begin_3") && !codes.includes("number_3") && !codes.includes("n_physdesc"));
  assert.ok(!sheet.problems.some((p) => /date|extent/.test(p) && !/extent types are not in the default list/.test(p)), sheet.problems.join("\n"));
  const { before, after } = roundTrip(ok.data, "x");
  assert.deepEqual(after, before);
  const back = csvToExport({ records: table("records.csv", exportToCsv(ok.data).files["records.csv"]), site: readSiteConfig("").site }, { now: NOW });
  assert.deepEqual(back.data.records.map((x) => x.dates ?? null), ok.data.records.map((x) => x.dates ?? null));
});

test("ArchivesSpace sheet: more dates and extents than the template, date text apart, extents without a number", () => {
  const { data, errors } = errorsOf(
    "id,parent_id,level,title,date,date_begin,date_end,extent\n" +
      "A,,fonds,Top,,,,\n" +
      "B,A,file,Many,,1900;1910;1920,1905;;,loose papers; 1 box; 2.5 metres; 3 maps\n" +
      "C,A,file,Apart,around the war,1930;1940,1935;1945,\n" +
      "D,A,file,Text only,明治初期,,,\n",
  );
  assert.deepEqual(errors, []);
  const sheet = exportToAspaceBulk(data);
  const [codes, , ...lines] = parseCsv(sheet.csv);
  const row = (title: string) => {
    const line = lines.find((l) => l[codes.indexOf("title")] === title)!;
    return Object.fromEntries(codes.map((k, i) => [k, line[i]]));
  };
  const many = row("Many");
  assert.deepEqual([many.begin, many.end, many.begin_2, many.end_2, many.begin_3, many.date_type_3], ["1900", "1905", "1910", "", "1920", "single"]);
  // Groups are numbered without a gap (the reader stops at the first empty one); text without a number is the note.
  assert.deepEqual([many.number, many.extent_type, many.number_2, many.extent_type_2, many.number_3, many.extent_type_3], ["1", "box", "2.5", "metres", "3", "maps"]);
  assert.equal(many.portion, "part");
  assert.equal(many.n_physdesc, "loose papers");
  const apart = row("Apart");
  assert.deepEqual([apart.begin, apart.end, apart.date_type, apart.expression], ["", "", "inclusive", "around the war"]);
  assert.deepEqual([apart.begin_2, apart.end_2, apart.expression_2, apart.begin_3, apart.end_3], ["1930", "1935", "", "1940", "1945"]);
  const text = row("Text only");
  assert.deepEqual([text.begin, text.date_type, text.expression, text.dates_label_2], ["", "single", "明治初期", ""]);
  const said = sheet.problems.join("\n");
  assert.match(said, /1 rows have several date ranges but a date text/);
  assert.match(said, /2 rows have more than the template's 2 dates/);
  assert.match(said, /1 rows have more than the template's 2 extents/);
  assert.match(said, /1 extents are not/);
});

test("ArchivesSpace bulk import: extent types outside the default v4.2.1 list are named, most frequent first", () => {
  const said = (extents: string[]) => {
    const rows = extents.map((e, i) => `R${i},A,file,T${i},${e}\n`).join("");
    const { data, errors } = csvToExport({ records: table("records.csv", `id,parent_id,level,title,extent\nA,,fonds,Fonds,9 crates\n${rows}`), site: readSiteConfig("").site }, { now: NOW });
    assert.deepEqual(errors, []);
    return exportToAspaceBulk(data).problems.filter((p) => /extent types/.test(p));
  };
  // Codes of the list are known. A label ("Volumes") depends on the interface language, so it is named too.
  assert.deepEqual(said(["3 volumes;1.5 linear_feet", "loose papers"]), []);
  const [message, ...rest] = said(["1 箱;2 volumes", "12 冊;3 箱", "1 Volumes"]);
  assert.deepEqual(rest, []);
  // The root is not a row, so its "crates" is not named.
  assert.match(message, /^3 extent types are not in the default list of ArchivesSpace v4\.2\.1: 箱 \(2\), 冊 \(1\), Volumes \(1\)\. /);
  assert.match(said(Array.from({ length: 23 }, (_, i) => `1 type${i}`))[0], /^23 extent types .*type19 \(1\) and 3 more \(see/);
});

test("unknown columns are errors; agent role columns must be declared", () => {
  const r = errorsOf("id,level,title,editor,tilte\nA,fonds,T,X,\n");
  assert.match(r.errors.join("\n"), /unknown column "editor".*roles/);
  assert.match(r.errors.join("\n"), /unknown column "tilte"/);
  assert.match(errorsOf("level,title\nfonds,T\n").errors.join("\n"), /required column "id"/);
});

test("image paths may not leave the images folder", () => {
  const r = errorsOf("id,level,title,image\nA,item,T,../secret.jpg\nB,item,T,/etc/x.jpg\n");
  assert.equal(r.errors.filter((e) => /inside the images folder/.test(e)).length, 2);
});

/** What must survive a round trip: every editable field, the tree, links and files, keyed by CSV id. */
function normalise(d: PublicExport, keyOf: (id: number) => string) {
  const agents = new Map(d.agents.map((a) => [a.id, a]));
  const subjects = new Map(d.subjects.map((s) => [s.id, s]));
  return Object.fromEntries(
    d.records.map((r) => [
      keyOf(r.id),
      {
        parent: r.parent_id == null ? null : keyOf(r.parent_id),
        order: d.records.filter((x) => x.parent_id === r.parent_id).sort((a, b) => a.position - b.position).map((x) => keyOf(x.id)),
        fields: [r.level, r.identifier, r.title, r.date_expression, r.date_begin, r.date_end, r.extent, r.creator_note, r.scope_content,
          r.arrangement, r.access_conditions, r.reproduction_conditions, r.custodial_history, r.notes, r.published,
          ...RECORD_OPTIONAL_COLUMNS.map((c) => r[c] ?? null)],
        agents: d.recordAgents.filter((l) => l.record_id === r.id).map((l) => {
          const a = agents.get(l.agent_id)!;
          return [l.role, a.name, a.kind, a.dates, a.description, a.authority_uri, a.sort_name ?? null];
        }),
        subjects: d.recordSubjects.filter((l) => l.record_id === r.id).map((l) => {
          const s = subjects.get(l.subject_id)!;
          return [s.term, s.scheme, s.authority_uri, s.sort_name ?? null];
        }),
        files: d.digitalObjects.filter((o) => o.record_id === r.id).sort((a, b) => a.position - b.position)
          .map((o) => [o.title, o.r2_key, o.url, o.iiif_service ?? null, o.iiif_manifest ?? false]),
      },
    ]),
  );
}

function roundTrip(data: PublicExport, prefix: string) {
  const { files, problems } = exportToCsv(data, { localKeyPrefix: prefix });
  const t = (name: keyof typeof files) => (files[name] ? table(name, files[name]!) : null);
  const back = csvToExport(
    { records: t("records.csv")!, agents: t("agents.csv"), subjects: t("subjects.csv"), files: t("files.csv"), site: readSiteConfig(files["site.yml"]).site },
    { now: NOW, localKeyPrefix: prefix },
  );
  assert.deepEqual(back.errors, []);
  // The CSV id of each record: read back from the CSV ("id" column, in the order written).
  const rows = t("records.csv")!;
  const csvIdOfNew = new Map(Object.entries(back.idMap.records).map(([k, n]) => [n, k]));
  const firstIds = rows.rows.map((r) => r[0]);
  // exportToCsv writes records in tree order; map the original numbers to the CSV ids by that order.
  const kids = new Map<number | null, number[]>();
  for (const r of [...data.records].sort((a, b) => a.position - b.position || a.id - b.id)) kids.set(r.parent_id, [...(kids.get(r.parent_id) ?? []), r.id]);
  const tree: number[] = [];
  const ids = new Set(data.records.map((r) => r.id));
  const walk = (list: number[]) => list.forEach((id) => (tree.push(id), walk(kids.get(id) ?? [])));
  walk(data.records.filter((r) => r.parent_id == null || !ids.has(r.parent_id)).sort((a, b) => a.position - b.position || a.id - b.id).map((r) => r.id));
  const csvIdOfOld = new Map(tree.map((id, i) => [id, firstIds[i]]));
  const before = normalise(data, (id) => csvIdOfOld.get(id)!);
  const after = normalise(back.data, (id) => csvIdOfNew.get(id)!);
  assert.equal(Object.keys(before).length, data.records.length); // every record has its own key
  return { before, after, problems, files, back };
}

test("round trip of the fixture: CSV -> export.json -> CSV -> export.json", () => {
  const first = csvToExport(fixtureInput(), { now: NOW });
  const { before, after, problems } = roundTrip(first.data, "images/");
  assert.deepEqual(problems, []);
  assert.deepEqual(after, before);
});

const realExport = new URL("../../../apps/public/data/export.json", import.meta.url);
test("round trip of apps/public/data/export.json (skipped when it has not been exported)", { skip: !existsSync(realExport) }, () => {
  const data = JSON.parse(readFileSync(realExport, "utf8")) as PublicExport;
  // r2_key in a D1 export is "records/<n>/..." with no images/ prefix.
  const { before, after, problems, back } = roundTrip(data, "");
  assert.deepEqual(problems, []);
  assert.deepEqual(after, before);
  assert.equal(back.data.records.length, data.records.length);
  assert.equal(back.data.digitalObjects.length, data.digitalObjects.length);
});

test("optional ISAD(G) columns, place and sort_name: read, validated, written only when used", () => {
  const d = csvToExport(fixtureInput(), { now: NOW }).data;
  const kaso = d.records.find((x) => x.identifier === "KASO")!;
  assert.equal(kaso.language, "jpn");
  assert.equal(kaso.rules_conventions, "ISAD(G) 第2版");
  assert.deepEqual([kaso.latitude, kaso.longitude, kaso.place], [35.6812, 139.7671, "架空町役場"]);
  assert.equal(d.records.find((x) => x.title === "第1回定例会 議事録")!.language, "ja;en");
  // A record without them has no such keys (export.json of a D1 site looks the same as before).
  const plain = d.records.find((x) => x.identifier === "KASO-1")!;
  assert.ok(!("language" in plain) && !("latitude" in plain) && !("admin_history" in plain));
  assert.equal(d.agents.find((a) => a.name === "田中 一郎")!.sort_name, "たなか いちろう");
  const r = errorsOf("id,level,title,language,latitude,longitude\nA,fonds,T,日本語,91,10\nB,fonds,T,jpn;xx1,35,\nC,fonds,T,,abc,1\n");
  const all = r.errors.join("\n");
  assert.match(all, /row 2 .*language: "日本語" is not an ISO 639 code/);
  assert.match(all, /row 2 .*latitude: "91" is not a latitude/);
  assert.match(all, /row 3 .*language: "xx1"/);
  assert.match(all, /row 3 .*longitude: empty; give both/);
  assert.match(all, /row 4 .*latitude: "abc"/);
  // exportToCsv: no optional columns for records that have none.
  const bare = csvToExport({ records: table("records.csv", "id,level,title\nA,fonds,T\n"), site: readSiteConfig(null).site }, { now: NOW });
  assert.equal(exportToCsv(bare.data).files["records.csv"].split("\r\n")[0].split(",").includes("language"), false);
});

test("EAD3 carries the ISAD(G) elements", () => {
  const d = csvToExport(fixtureInput(), { now: NOW }).data;
  const root = d.records.find((x) => x.identifier === "KASO")!;
  const sub = d.records.filter((x) => x.root_id === root.id);
  const xml = toEad3({ records: sub, rootId: root.id, agencyName: "A", generatedAt: NOW });
  for (const tag of ["bioghist", "acqinfo", "appraisal", "accruals", "phystech", "otherfindaid", "originalsloc", "altformavail",
    "relatedmaterial", "bibliography", "processinfo", "conventiondeclaration"]) assert.match(xml, new RegExp(`<${tag}[ >]`), tag);
  assert.match(xml, /<language langcode="jpn"\/>/);
  assert.match(xml, /<language langcode="eng"\/>/); // ISO 639-1 en -> 639-2/B
  assert.match(xml, /<descriptivenote><p>日本語。一部に英文の書簡を含む。<\/p><\/descriptivenote>/);
  assert.match(xml, /<geogname><part>架空町役場<\/part><geographiccoordinates coordinatesystem="WGS84">35.6812,139.7671<\/geographiccoordinates><\/geogname>/);
  assert.match(xml, /<eventtype value="created"\/><eventdatetime>2026-12-10 作成<\/eventdatetime>/);
});

test("MARCXML describes the collection in one record", () => {
  const d = csvToExport(fixtureInput(), { now: NOW }).data;
  const root = d.records.find((x) => x.identifier === "KASO")!;
  const person = (id: number, name: string, kind: "person" | "corporate" | "family", dates: string | null = null) =>
    ({ id, name, kind, dates, description: null, authority_uri: null });
  const xml = toMarcXml({
    record: { ...root, language: "ja;en", extent: "3 boxes; 2 maps", date_begin: "1930", date_end: "1940", title: "A & B",
      originals_location: "Holder X", copies_location: "Holder Y", related_materials: "Papers Z", publication_note: "Book\n\nArticle" },
    agents: [
      { record_id: root.id, role: "creator", agent: person(1, "Town office", "corporate") },
      { record_id: root.id, role: "creator", agent: person(2, "Smith, John", "person", "1900-1950") },
      { record_id: root.id, role: "subject", agent: person(3, "山田家", "family") },
      { record_id: root.id + 1, role: "creator", agent: person(4, "Lower level", "person") },
    ],
    subjects: [{ record_id: root.id, subject: { id: 1, term: "Towns", scheme: "lcsh", authority_uri: "http://example.org/t" } }],
    agencyName: "Agency", repositoryName: "Holder", catalogLanguage: "ja", url: "https://example.org/records/1/", generatedAt: NOW,
  });
  const field = (tag: string) => [...xml.matchAll(new RegExp(`<datafield tag="${tag}" ind1="(.)" ind2="(.)">([^]*?)</datafield>`, "g"))]
    .map((m) => m[1] + m[2] + [...m[3].matchAll(/<subfield code="(.)">([^]*?)<\/subfield>/g)].map((s) => `$${s[1]}${s[2]}`).join(""));
  assert.equal(/<leader>(.*)<\/leader>/.exec(xml)![1].length, 24);
  const f008 = /tag="008">(.*)<\/controlfield>/.exec(xml)![1];
  assert.equal(f008.length, 40);
  assert.equal(f008.slice(6, 15), "i19301940");
  assert.equal(f008.slice(35, 38), "mul"); // jpn and eng
  assert.deepEqual(field("041"), ["  $ajpn$aeng"]);
  assert.deepEqual(field("040"), ["  $aAgency$bjpn$cAgency"]);
  assert.deepEqual(field("110"), ["2 $aTown office$ecreator"]);
  assert.deepEqual(field("700"), ["1 $aSmith, John$d1900-1950$ecreator"]);
  assert.deepEqual(field("600"), ["34$a山田家"]);
  assert.match(field("245")[0], /^10\$aA &amp; B\$f/);
  assert.deepEqual(field("300"), ["  $a3 boxes", "  $a2 maps"]);
  assert.deepEqual(field("650"), [" 0$aTowns$0http://example.org/t"]);
  assert.deepEqual(field("852"), ["  $aHolder"]);
  assert.equal(field("856").length, 1);
  assert.deepEqual(field("535"), ["1 $aHolder X", "2 $aHolder Y"]);
  assert.deepEqual(field("581"), ["  $aBook Article"]); // no line breaks in a subfield
  for (const tag of ["520", "541", "544", "545", "546", "555", "583", "584", "651"]) assert.ok(field(tag).length, tag);
  assert.doesNotMatch(xml, /Lower level/);
  const tags = [...xml.matchAll(/<datafield tag="(\d+)"/g)].map((m) => m[1]);
  assert.deepEqual(tags, [...tags].sort());
});

function describedFixture() {
  const d = csvToExport(fixtureInput(), { now: NOW }).data;
  const root = { ...d.records.find((x) => x.identifier === "KASO")!, language: "ja", date_begin: "1930", date_end: "1940", date_expression: "1930-1940" };
  const child = { ...root, id: root.id + 900, parent_id: root.id, level: "item" as const, identifier: "KASO-1", title: "Letter <1> & more", date_expression: null, date_begin: "1935-05", date_end: "1935-05", place: "Kaso", latitude: 35, longitude: 139, scope_content: "About a letter", access_conditions: "Open" };
  const person = { id: 1, name: "Smith, John", kind: "person" as const, dates: "1900-1950", description: null, authority_uri: "http://example.org/a" };
  const files = [
    { title: "p1", mime: "image/jpeg", size: 1234, url: "https://example.org/files/a&b.jpg" },
    { title: null, mime: "application/pdf", size: null, url: "https://example.org/files/c.pdf" },
  ];
  const described = [{
    record: child, files, url: "https://example.org/records/1/", agents: [{ role: "creator" as const, agent: person }, { role: "subject" as const, agent: { ...person, id: 2, name: "Town", kind: "corporate" as const } }],
    subjects: [{ id: 1, term: "Letters", scheme: "LCSH", authority_uri: null }],
    parent: { title: root.title, identifier: root.identifier, url: "https://example.org/records/0/" },
  }];
  return { root, child, described };
}

test("MODS: one record for each described record, with names, dates and the host", () => {
  const { described } = describedFixture();
  const xml = toModsCollection({ records: described, agencyName: "Agency", repositoryName: "Holder" });
  assert.equal([...xml.matchAll(/<mods /g)].length, 1);
  assert.match(xml, /<mods version="3.8" ID="r\d+">/);
  assert.match(xml, /<title>Letter &lt;1&gt; &amp; more<\/title>/);
  assert.match(xml, /<name type="personal" valueURI="http:\/\/example.org\/a">\s*<namePart>Smith, John<\/namePart>\s*<namePart type="date">1900-1950<\/namePart>\s*<role>\s*<roleTerm type="text" authority="marcrelator">creator<\/roleTerm>\s*<roleTerm type="code" authority="marcrelator">cre<\/roleTerm>/);
  assert.match(xml, /<subject>\s*<name type="corporate"[^>]*>/); // an agent with the role subject is a subject
  assert.match(xml, /<dateCreated encoding="w3cdtf" keyDate="yes">1935-05<\/dateCreated>/); // one month, not a range
  assert.match(xml, /<subject authority="lcsh">\s*<topic>Letters<\/topic>/);
  assert.match(xml, /<coordinates>35, 139<\/coordinates>/);
  assert.match(xml, /<accessCondition type="restriction on access">Open<\/accessCondition>/);
  assert.match(xml, /<relatedItem type="host">[^]*<title>[^]*<\/title>[^]*<\/relatedItem>/);
  assert.match(xml, /<typeOfResource>mixed material<\/typeOfResource>/); // an image and a PDF
  assert.match(xml, /<url access="raw object" displayLabel="p1">https:\/\/example.org\/files\/a&amp;b.jpg<\/url>/);
  assert.match(xml, /<physicalLocation>Holder<\/physicalLocation>/);
});

test("METS: files in fileSec, the hierarchy down to the records with files in structMap, valid IDs", () => {
  const { root, child, described } = describedFixture();
  const xml = toMets({ records: [root, child], rootId: root.id, described, agencyName: "Agency", url: "https://example.org/records/0/", generatedAt: NOW });
  assert.equal([...xml.matchAll(/<dmdSec /g)].length, 1); // only the record with files
  assert.match(xml, /<file ID="f\d+-1" MIMETYPE="image\/jpeg" SIZE="1234">/);
  assert.match(xml, /<file ID="f\d+-2" MIMETYPE="application\/pdf">/); // no SIZE when unknown
  assert.match(xml, /xlink:href="https:\/\/example.org\/files\/a&amp;b.jpg" xlink:title="p1"/);
  assert.match(xml, /<div TYPE="item" LABEL="Letter &lt;1&gt; &amp; more" DMDID="dmd-r\d+">\s*<fptr FILEID="f\d+-1"\/>\s*<fptr FILEID="f\d+-2"\/>/);
  assert.match(xml, /<dc:title>Letter &lt;1&gt; &amp; more<\/dc:title>/);
  const ids = [...xml.matchAll(/ ID="([^"]*)"/g)].map((m) => m[1]);
  assert.ok(ids.every((i) => /^[A-Za-z_][\w.-]*$/.test(i)), ids.join());
  assert.equal(new Set(ids).size, ids.length);
  const fileIds = new Set([...xml.matchAll(/<file ID="([^"]*)"/g)].map((m) => m[1]));
  for (const m of xml.matchAll(/FILEID="([^"]*)"/g)) assert.ok(fileIds.has(m[1]));
});

test("MODS and METS are cut in parts when a file would pass the size limit", () => {
  const { root, child, described } = describedFixture();
  const many = [1, 2, 3, 4].map((k) => ({ ...described[0], record: { ...child, id: child.id + k, identifier: `X-${k}` } }));
  const ctx = { agencyName: "Agency" };
  assert.equal(toModsCollections({ ...ctx, records: many }).length, 1);
  const parts = toModsCollections({ ...ctx, records: many }, 4000);
  assert.ok(parts.length > 1);
  assert.equal(parts.join("").match(/<mods /g)!.length, 4); // every record once
  assert.ok(parts.every((p) => p.startsWith("<?xml") && p.endsWith("</modsCollection>\n")));
  const input = { records: [root, ...many.map((d) => d.record)], rootId: root.id, described: many, agencyName: "Agency" };
  const mets = toMetsParts(input, 4000);
  assert.ok(mets.length > 1);
  assert.equal(mets.join("").match(/<file /g)!.length, 8);
  assert.ok(mets.every((m) => /<structMap TYPE="logical"[^]*<div TYPE="collection|<div TYPE="fonds|<div TYPE="[a-z]+" LABEL="架空/.test(m)));
  assert.equal(toMetsParts({ ...input, described: [] }).length, 1); // nothing to describe: still a file
});

const atomCsv = new URL("../../../samples/fixture/atom/records.csv", import.meta.url);
// Fictional rows under the header of AtoM's ISAD template (artefactual/atom qa/2.x,
// lib/task/import/example/isad/example_information_objects_isad.csv, commit 69a949d).
test("AtoM's ISAD CSV template is read through the aliases", () => {
  const r = csvToExport({ records: table("atom.csv", decodeText(readFileSync(atomCsv)).text), site: readSiteConfig(null).site }, { now: NOW });
  assert.deepEqual(r.errors, []);
  assert.match(r.warnings.join("\n"), /AtoM columns ignored .*culture/);
  const [fonds] = r.data.records;
  assert.equal(fonds.level, "fonds");
  assert.equal(r.data.records.length, 1); // the item is publicationStatus Draft: not public
  assert.equal(fonds.publication_note, "Town history, 1980.\n\nSecond article, 1990.");
  assert.equal(fonds.language, "en;fr");
  assert.equal(fonds.date_begin, "2015-01-01"); // first event only
  assert.equal(fonds.date_end, "2016-12-31");
  assert.equal(fonds.description_dates, "Created 2026-12-10");
  assert.equal(fonds.archivist_note, "Accession records.\n\nDescribed by a test."); // sources + archivistNote
  assert.equal(fonds.notes, "First note.\n\nSecond note.");
  assert.equal(fonds.place, "Town A; Town B");
  const roles = r.data.recordAgents.filter((l) => l.record_id === fonds.id).map((l) => l.role);
  assert.deepEqual(roles.sort(), ["creator", "creator", "subject", "subject"]);
  assert.equal(r.data.digitalObjects.length, 1);
});

test("ArchivesSpace bulk import spreadsheet: header rows, hierarchy, notes, slots", () => {
  const d = csvToExport(fixtureInput(), { now: NOW }).data;
  const kaso = d.records.find((x) => x.identifier === "KASO")!;
  const b = exportToAspaceBulk(d, { rootId: kaso.id });
  const rows = parseCsv(b.csv);
  assert.match(rows[0][0], /^ArchivesSpace field code/);
  assert.equal(rows[1][0], "Field name");
  const h = rows[0];
  const col = (row: string[], name: string) => row[h.indexOf(name)];
  const data = rows.slice(2);
  assert.equal(data.length, d.records.filter((x) => x.root_id === kaso.id).length - 1); // the resource row itself is not written
  assert.ok(data.every((r) => r[0] === ""));
  assert.equal(col(data[0], "ead"), "KASO");
  assert.equal(col(data[0], "hierarchy"), "1");
  const item = data.find((r) => col(r, "title") === "第1回定例会 議事録")!;
  assert.equal(col(item, "hierarchy"), "3");
  assert.deepEqual([col(item, "l_lang"), col(item, "l_lang_2")], ["jpn", "eng"]);
  assert.equal(col(item, "n_phystech"), "虫損あり（架空）。");
  assert.equal(col(item, "n_bibliography"), "『架空町史』1980 年（架空）。");
  assert.throws(() => exportToAspaceBulk(d), /2 collections/);
  // More agents than the template's five people slots: extra slot columns, counted.
  const many = { ...d, agents: [...d.agents, ...[1, 2, 3, 4, 5, 6].map((i) => ({ id: 900 + i, kind: "person" as const, name: `P${i}`, dates: null, description: null, authority_uri: null }))],
    recordAgents: [...d.recordAgents, ...[1, 2, 3, 4, 5, 6].map((i) => ({ record_id: item ? d.records.find((x) => x.title === "第1回定例会 議事録")!.id : 0, agent_id: 900 + i, role: "subject" }))] };
  const b2 = exportToAspaceBulk(many, { rootId: kaso.id });
  assert.ok(parseCsv(b2.csv)[0].includes("people_agent_header_6"));
  assert.equal(b2.overflow.records, 1);
  assert.equal(b2.overflow.agentLinks, 1);
  assert.match(b2.problems.join("\n"), /1 rows have more agents/);
});

test("likely duplicate agents and subjects are warned about, not merged", () => {
  const r = csvToExport({
    records: table(
      "records.csv",
      'id,level,title,creator,subjects\nA,fonds,One,架空町議会;山田 太郎,地方行政\nB,file,Two,架空町議會,地方 行政\nC,file,Three,"Smith John;Smith, John",Kyoto\nD,file,Four,山田太郎,kyoto\n',
    ),
    agents: table("agents.csv", 'id,name,dates\n,架空町議会,\n,"Smith, John",1800-1850\n,Smith John,1900-1950\n'),
    subjects: table("subjects.csv", "id,term,scheme\n,Kyoto,place\n,kyoto,local\n"),
    site: readSiteConfig(null).site,
  });
  assert.deepEqual(r.errors, []);
  const warn = r.warnings.join("\n");
  // An old kanji form (會) and a space are ignored; a name found only in records.csv says so.
  assert.match(warn, /agents: these may be the same: "架空町議会" \(agents.csv row 2\), "架空町議會" \(records.csv only\)/);
  assert.match(warn, /agents: these may be the same: "山田 太郎" \(records.csv only\), "山田太郎" \(records.csv only\)/);
  assert.match(warn, /subjects: these may be the same: "地方行政" .*"地方 行政"/);
  // Different dates (agents) and different schemes (subjects) mean different entries.
  assert.doesNotMatch(warn, /Smith/);
  assert.doesNotMatch(warn, /Kyoto/i);
  // Nothing is merged.
  assert.equal(r.data!.agents.length, 6);
});
