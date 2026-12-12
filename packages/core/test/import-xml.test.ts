// EAD and MARCXML -> CSV (import-xml.ts), with the XML reader of scripts/lib/xml.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  csvToExport, decodeText, importXml, parseCsv, readSiteConfig, toEad3, toMarcXml, toTable, RECORD_FIELD_COLUMNS, RECORD_OPTIONAL_COLUMNS,
} from "../src/index.ts";
import type { ImportResult, PublicExport } from "../src/index.ts";
// @ts-expect-error plain JavaScript beside the scripts
import { decodeXml, parseXml } from "../../../scripts/lib/xml.mjs";

const here = new URL("./fixtures/xml/", import.meta.url);
const fixtureDir = new URL("../../../samples/fixture/", import.meta.url);
const NOW = "2026-01-01T00:00:00Z";
const xml = (name: string) => ({ name, root: parseXml(decodeXml(readFileSync(new URL(name, here)))) });

type Row = Record<string, string>;
const rows = (r: ImportResult): Row[] => {
  const t = toTable("records.csv", parseCsv(r.files["records.csv"]));
  return t.rows.map((row) => Object.fromEntries(t.header.map((h, i) => [h, row[i]])));
};
/** Run the site's own converter over an import result. */
function convert(r: ImportResult) {
  const t = (n: string) => (r.files[n] ? toTable(n, parseCsv(r.files[n])) : null);
  const site = readSiteConfig(r.files["site.yml"]);
  assert.deepEqual(site.errors, []);
  return csvToExport({ records: t("records.csv")!, agents: t("agents.csv"), subjects: t("subjects.csv"), files: t("files.csv"), site: site.site }, { now: NOW });
}
const hasColumn = (c: string) => ([...RECORD_FIELD_COLUMNS, ...RECORD_OPTIONAL_COLUMNS] as readonly string[]).includes(c);
const dropped = (r: ImportResult) => Object.fromEntries(r.dropped);
const moved = (r: ImportResult) => Object.fromEntries(r.moved);

test("EAD 2002 with a DTD declaration: levels, dates, extents, agents, subjects, files, and what is left out", () => {
  const r = importXml([xml("ead2002.xml")]);
  const c = convert(r);
  assert.deepEqual(c.errors, []);
  const [top, series, folder, item, group, other, cls, hidden] = rows(r);
  assert.deepEqual([top.level, series.level, folder.level, item.level], ["collection", "series", "file", "item"]);
  assert.equal(top.title, "Example Town Council Papers"); // <emph> inside the title is read as text
  assert.equal(folder.title, "Minutes"); // the nested <unitdate> is a date, not part of the title
  assert.deepEqual([folder.date_begin, folder.date_end], ["1920", "1920"]);
  // bulk dates are shown in the date text but are not a range
  assert.deepEqual([top.date, top.date_begin, top.date_end], ["1920-1955 (bulk: 1940-1945)", "1920", "1955"]);
  assert.deepEqual([item.date_begin, item.date_end], ["1921-01-01", "1921-12-31"]); // packed normal form
  assert.equal(top.extent, "3 boxes;1 oversize folder");
  assert.equal(top.language, "eng;fre");
  // unsupported levels are mapped, with a warning each
  assert.deepEqual([group.level, other.level, cls.level], ["fonds", "file", "series"]);
  assert.ok(r.warnings.some((w) => /level "recordgrp".*"fonds"/.test(w)));
  assert.ok(r.warnings.some((w) => /level "otherlevel folder".*"file"/.test(w)));
  assert.ok(r.warnings.some((w) => /level "class".*"series"/.test(w)));
  // agents: origination label -> role, controlaccess role -> a declared role column, the rest subject
  assert.equal(top.creator, "Example Town Council");
  assert.equal(top.source, "Doe, Jane, 1900-1980");
  assert.equal(top.photographer, "Roe, Richard");
  assert.equal(top.subject, "Example Library");
  assert.match(r.files["site.yml"], /photographer: /);
  assert.equal(r.files["agents.csv"].includes("http://example.org/auth/etc"), true); // authfilenumber that is a URL
  assert.equal(top.subjects, "Municipal government;Minutes");
  // a place with coordinates becomes place + latitude + longitude
  assert.deepEqual([top.place, top.latitude, top.longitude], ["Example Town", "35.5", "139.5"]);
  // notes: paragraphs, lists, header-only fields
  assert.equal(top.admin_history, "The council met from 1920.\n\nIt was merged in 1955.");
  assert.equal(top.abstract, "Minutes and letters of a fictional town council.");
  assert.match(top.scope_content, /^Minutes, letters and plans\.\n\n- Minutes\n- Letters$/);
  assert.equal(top.archivist_note, "Processed in 2026.");
  assert.equal(item.notes, "Water damage."); // <odd>
  // files: image, IIIF info.json
  assert.deepEqual(c.data.digitalObjects.map((d) => d.iiif_service ?? d.url), ["http://example.org/img/minutes1920.jpg", "http://example.org/iiif/abc/info.json".replace("/info.json", "")]);
  // audience="internal" is not published
  assert.deepEqual([hidden.published, top.published], ["0", "1"]);
  assert.equal(c.data.records.length, 7); // the hidden one is not in the public data
  // nothing disappears silently: a container or physloc goes to its column when records.csv has one, else to notes, counted
  if (hasColumn("container")) assert.equal(folder.container, "box 1, folder 1");
  else {
    assert.match(folder.notes, /Container: box 1, folder 1/);
    assert.equal(moved(r)[`container -> notes (no column "container")`], 1);
  }
  if (hasColumn("location")) assert.equal(top.location, "Stack 7");
  else assert.match(top.notes, /Physical location: Stack 7/);
  // what has nowhere to go is counted per element
  assert.equal(top.index, "Example"); // <index> is read since the `index` column exists (it was the example of a dropped element)
  assert.equal(dropped(r).index, undefined);
  assert.equal(dropped(r).weirdnote, 1);
  assert.equal(dropped(r).head, 1);
});

test("EAD3: structured dates, name parts, extents, language notes, digital objects, rules and description dates", () => {
  const r = importXml([xml("ead3.xml")]);
  assert.deepEqual(convert(r).errors, []);
  const [top, , file, item] = rows(r);
  assert.equal(top.level, "fonds");
  assert.deepEqual([top.date, top.date_begin, top.date_end], ["1901-1999 (bulk: 1950)", "1901", "1999-12-31"]);
  assert.equal(file.date_begin, "1901-05");
  assert.deepEqual([item.date_begin, item.date_end], ["1902-01-01", "1902-12-31"]);
  assert.equal(top.extent, "12 linear feet;Also 3 reels.");
  assert.equal(top.creator, "Smith, Ann;A club");
  assert.match(r.files["agents.csv"], /"Smith, Ann",person,1880-1950/);
  assert.equal(top.source, "Town Museum"); // relator="source"
  assert.equal(top.language, "jpn");
  assert.equal(top.language_note, "Mostly Japanese.\n\nLatin"); // the second langmaterial has no langcode: its text is the note
  assert.equal(top.rules_conventions, "Described after ISAD(G)."); // processinfo localtype="rules"
  assert.equal(top.archivist_note, "Processed by the archivist.");
  assert.equal(top.related_materials, "See also the Town Papers.");
  assert.equal(top.separated_material, "Photographs moved.");
  assert.match(top.admin_history, /^Founded 1901\.\n\n1901: Founded$/); // chronlist
  assert.equal(top.description_dates, "2026-01-01"); // maintenanceevent created
  assert.match(r.files["files.csv"], /iiif_manifest/);
  assert.match(top.notes, /Digital object: relative\/b\.tif/); // not an http(s) address: kept as text
  assert.equal(r.counts.files, 2);
  assert.equal(r.files["site.yml"].includes("Lantern Society Library (fictional)"), true); // agency from the control block
});

test("MARCXML: one record each; archival fields, names with relators, subjects with subdivisions, 856 links", () => {
  const r = importXml([xml("marc.xml")]);
  assert.deepEqual(convert(r).errors, []);
  const [a, b] = rows(r);
  assert.equal(r.counts.records, 2); // the third record is deleted (leader/05 = d)
  assert.ok(r.warnings.some((w) => /deleted/.test(w)));
  assert.deepEqual([a.id, a.level, a.identifier, a.title], ["MS 100", "collection", "MS 100", "Jane Doe papers"]); // 099 before 001
  assert.deepEqual([a.date, a.date_begin, a.date_end], ["1950-1975 (bulk: 1960-1970)", "1950", "1975"]);
  assert.equal(a.extent, "4 boxes;20 photographs");
  assert.equal(a.creator, "Doe, Jane");
  assert.equal(a.source, "Roe, Richard"); // 700 $e former owner
  assert.equal(a.subject, "Poe, Edgar;Example Press;Fictional Library"); // 600, 610, 710 without relator
  assert.equal(a.subjects, "Authors, Fictional -- Japan -- Correspondence;Example Town");
  assert.match(r.files["subjects.csv"], /lcsh/);
  assert.equal(a.creator_note, "Doe family"); // 720
  assert.equal(a.language, "jpn;eng");
  for (const [col, text] of Object.entries({
    arrangement: "Arranged by year.", access_conditions: "Open for research.", scope_content: "Letters and diaries.", copies_location: "Copies at the branch.",
    reproduction_conditions: "Copyright held by the donor.", acquisition_source: "Gift of Roe, 1990.", related_materials: "See the Roe papers.",
    admin_history: "Jane Doe was a fictional writer.", finding_aids: "Box list available.", custodial_history: "Kept by the family.",
    appraisal: "Weeded in 2010.", accruals: "More expected.",
  })) assert.equal(a[col], text, col);
  assert.match(a.notes, /^A general note\./);
  assert.match(a.preferred_citation, /^Jane Doe papers, Fictional Library\./);
  assert.match(a.notes, /Related resource: Finding aid online http:\/\/example\.org\/ms100/); // 856 ind2 = 2 is not a file
  assert.match(r.files["files.csv"], /MS 100,http:\/\/example\.org\/ms100\/p1\.jpg,,,Page 1/);
  assert.equal(r.files["site.yml"].includes("agency: \"Fictional Library\""), true);
  // second record: title from $a $b $k, a date taken from 264 $c, level from the leader
  assert.deepEqual([b.title, b.level, b.date_begin], ["A single letter : to a friend / letter", "item", "1901"]);
  assert.equal(dropped(r)["MARC 999"], 1);
  assert.equal(dropped(r)["MARC 260 $a $b (place, publisher)"], 1);
});

test("EAD3 as ArchivesSpace writes it (shapes seen in public finding aids)", () => {
  const ead = `<ead xmlns="http://ead3.archivists.org/schema/"><control><filedesc><titlestmt><titleproper>T</titleproper></titlestmt></filedesc>
    <conventiondeclaration><abbr>dacs</abbr><citation>Describing Archives: A Content Standard</citation></conventiondeclaration>
    <conventiondeclaration><abbr>local</abbr></conventiondeclaration></control>
    <archdesc level="collection"><did><unittitle>日清戦争錦絵</unittitle><unitid>X 1</unitid>
      <unitdate unitdatetype="inclusive" normal="1890/1910">1890-1910</unitdate><unitdate unitdatetype="bulk" normal="1894/1895">1894-1895</unitdate>
      <daoset><dao daotype="unknown" href="https://example.org/manifests/16561308" linktitle="69 images" linkrole="text-json"/>
        <dao daotype="unknown" href="https://example.org/iiif/2/1/full/!150,150/0/default.jpg" linkrole="image-thumbnail"/>
        <dao daotype="unknown" href="https://example.org/catalog/16561308" linktitle="69 images" linkrole="text-html"/></daoset>
      <daoset><dao daotype="unknown" href="https://example.org/r/abc" linkrole="video-streaming"/>
        <dao daotype="unknown" href="https://example.org/thumbs/open-uri2020-s0uj4a?1587" linkrole="image-thumbnail"/>
        <descriptivenote><p>Interview 1</p></descriptivenote></daoset></did>
      <relatedmaterial><p>See <ref href="https://example.org/a">the guide</ref>, <ref href="example.com">the museum</ref>, <ref target="ref10">below</ref>.</p></relatedmaterial>
      <controlaccess><subject source="local"><part localtype="topical">Authors, English</part><part localtype="temporal">20th Century</part></subject>
        <persname relator="subject"><part>Ito, Hirobumi</part><part>Prince</part></persname></controlaccess></archdesc></ead>`;
  const r = importXml([{ name: "aspace.xml", root: parseXml(ead) }]);
  assert.deepEqual(convert(r).errors, []);
  const [top] = rows(r);
  assert.equal(top.rules_conventions, "Describing Archives: A Content Standard; local");
  assert.deepEqual([top.date, top.date_begin, top.date_end], ["1890-1910 (bulk: 1894-1895)", "1890", "1910"]);
  assert.equal(top.related_materials, "See the guide (https://example.org/a), the museum (example.com), below.");
  assert.equal(top.subjects, "Authors, English -- 20th Century"); // subdivisions, not one more comma
  assert.equal(top.subject, "Ito, Hirobumi, Prince");
  const t = toTable("files.csv", parseCsv(r.files["files.csv"]));
  const files = t.rows.map((row) => Object.fromEntries(t.header.map((h, i) => [h, row[i]])));
  assert.deepEqual(files.map((f) => [f.iiif_manifest || f.image, f.title]), [
    ["https://example.org/manifests/16561308", "69 images"],
    ["https://example.org/thumbs/open-uri2020-s0uj4a?1587", "Interview 1"], // no extension, but linkrole says it is a picture
  ]);
  assert.equal(dropped(r)["dao (a thumbnail beside an IIIF address)"], 1);
  assert.match(top.notes, /Digital object: 69 images https:\/\/example\.org\/catalog\/16561308/);
  assert.match(top.notes, /Digital object: Interview 1 https:\/\/example\.org\/r\/abc/);
});

test("several files make one folder; identifiers that repeat get generated ids", () => {
  const r = importXml([xml("ead2002.xml"), xml("ead3.xml"), xml("marc.xml")]);
  assert.deepEqual(convert(r).errors, []);
  assert.deepEqual(r.sources.map((s) => [s.format, s.records]), [["ead2002", 8], ["ead3", 4], ["marcxml", 2]]);
  const ids = rows(r).map((x) => x.id);
  assert.equal(new Set(ids).size, ids.length);
});

test("round trip: samples/fixture -> EAD3 (toEad3) -> import: the fields that come back, and the ones that do not", () => {
  const t = (n: string) => toTable(n, parseCsv(decodeText(readFileSync(new URL(n, fixtureDir))).text));
  const orig = csvToExport({ records: t("records.csv"), agents: t("agents.csv"), subjects: t("subjects.csv"), files: t("files.csv"), site: readSiteConfig(readFileSync(new URL("site.yml", fixtureDir), "utf8")).site }, { now: NOW }).data;
  const roots = orig.records.filter((r) => r.parent_id == null);
  const docs = roots.map((root) => {
    const sub = orig.records.filter((x) => x.root_id === root.id || x.id === root.id);
    const ids = new Set(sub.map((x) => x.id));
    const agents = orig.recordAgents.filter((l) => ids.has(l.record_id)).map((l) => ({ record_id: l.record_id, role: l.role as "creator", agent: orig.agents.find((a) => a.id === l.agent_id)! }));
    const subjects = orig.recordSubjects.filter((l) => ids.has(l.record_id)).map((l) => ({ record_id: l.record_id, subject: orig.subjects.find((s) => s.id === l.subject_id)! }));
    return { name: `${root.identifier}.xml`, root: parseXml(toEad3({ records: sub, rootId: root.id, agents, subjects, agencyName: "X" })) };
  });
  const r = importXml(docs);
  const back = convert(r);
  assert.deepEqual(back.errors, []);
  assert.deepEqual(back.warnings, []);

  // Compare record by record in tree order (identifiers such as "001" repeat under different parents).
  const inTreeOrder = (d: PublicExport) => {
    const kids = new Map<number | null, PublicExport["records"]>();
    d.records.forEach((x) => kids.set(x.parent_id, [...(kids.get(x.parent_id) ?? []), x]));
    const out: PublicExport["records"] = [];
    const walk = (l: PublicExport["records"]) => [...l].sort((a, b) => a.position - b.position).forEach((x) => (out.push(x), walk(kids.get(x.id) ?? [])));
    walk(kids.get(null) ?? []);
    return out;
  };
  const A = inTreeOrder(orig), B = inTreeOrder(back.data);
  assert.equal(B.length, A.length);
  const columns = [...RECORD_FIELD_COLUMNS, ...RECORD_OPTIONAL_COLUMNS].filter((c) => c !== "id" && c !== "parent_id");
  const different = new Set<string>();
  A.forEach((x, i) => columns.forEach((c) => JSON.stringify((x as never)[c] ?? null) !== JSON.stringify((B[i] as never)[c] ?? null) && different.add(c)));
  // Lost on the way back, and why: a line break inside a paragraph (the XML cannot tell it from the wrapping of
  // the file) and the language code (ja is written as the ISO 639-2/B code jpn: the same language).
  assert.deepEqual([...different].sort(), ["language", "scope_content"]);
  // Everything else of the description is carried: dates, extent, all ISAD(G) notes, place and coordinates.
  const link = (d: PublicExport) => new Set(d.recordAgents.map((l) => `${d.records.find((x) => x.id === l.record_id)!.title}|${l.role}|${d.agents.find((x) => x.id === l.agent_id)!.name}`));
  const la = link(orig), lb = link(back.data);
  // toEad3 writes the creators of the top record only, and all other agents as access points without a role:
  // creators of lower levels are not in the EAD3 file, and roles other than creator come back as "subject".
  assert.ok([...lb].every((x) => la.has(x) || x.split("|")[1] === "subject"));
  assert.ok([...la].some((x) => !lb.has(x)));
  const terms = (d: PublicExport) => new Set(d.recordSubjects.map((l) => `${d.records.find((x) => x.id === l.record_id)!.title}|${d.subjects.find((x) => x.id === l.subject_id)!.term}`));
  assert.deepEqual([...terms(back.data)].sort(), [...terms(orig)].sort()); // subjects: all back
  assert.equal(back.data.digitalObjects.length, 0); // toEad3 does not write the files
});

test("round trip: MARCXML written by toMarcXml comes back as one record", () => {
  const t = (n: string) => toTable(n, parseCsv(decodeText(readFileSync(new URL(n, fixtureDir))).text));
  const d = csvToExport({ records: t("records.csv"), agents: t("agents.csv"), subjects: t("subjects.csv"), files: t("files.csv"), site: readSiteConfig(readFileSync(new URL("site.yml", fixtureDir), "utf8")).site }, { now: NOW }).data;
  const root = d.records.find((x) => x.identifier === "KASO")!;
  const agents = d.recordAgents.filter((l) => l.record_id === root.id).map((l) => ({ record_id: root.id, role: l.role as "creator", agent: d.agents.find((a) => a.id === l.agent_id)! }));
  const subjects = d.recordSubjects.filter((l) => l.record_id === root.id).map((l) => ({ record_id: root.id, subject: d.subjects.find((s) => s.id === l.subject_id)! }));
  const marc = toMarcXml({ record: root, agents, subjects, agencyName: "Agency", url: "https://example.org/r/1/", generatedAt: NOW });
  const r = importXml([{ name: "marc.xml", root: parseXml(marc) }]);
  assert.deepEqual(convert(r).errors, []);
  const [x] = rows(r);
  const back = convert(r).data.records[0];
  const same = ["identifier", "title", "level", "extent", "scope_content", "arrangement", "access_conditions", "reproduction_conditions", "custodial_history", "admin_history",
    "acquisition_source", "appraisal", "accruals", "language_note", "finding_aids", "related_materials", "publication_note", "date_begin", "date_end"] as const;
  const lost = same.filter((c) => (root[c] ?? null) !== (back[c] ?? null));
  // a line break inside a paragraph is a space in MARC; the others are equal
  assert.deepEqual(lost, ["scope_content"]);
  assert.equal(x.creator, "架空町役場");
  assert.match(r.files["files.csv"] ?? "", /^$/); // the 856 of toMarcXml is a link to the page, not a file
  assert.match(x.notes, /Related resource: Finding aid online https:\/\/example\.org\/r\/1\//);
  // not in the file the exporter writes (rules, description dates), or read as a subject (the place, a 651)
  for (const c of ["description_dates", "rules_conventions", "place"]) assert.equal(x[c] ?? "", "", c);
  assert.match(x.subjects, /架空町役場/);
});

test("untrusted XML: DTD entities, deep nesting, other formats and broken files are refused", () => {
  const bomb = '<?xml version="1.0"?><!DOCTYPE ead [<!ENTITY a "aaaaaaaaaa"><!ENTITY b "&a;&a;&a;&a;&a;&a;&a;&a;&a;&a;">]><ead><archdesc level="file"><did><unittitle>&b;</unittitle></did></archdesc></ead>';
  assert.throws(() => parseXml(bomb), /not well-formed XML: .*undefined entity/);
  const external = '<?xml version="1.0"?><!DOCTYPE ead SYSTEM "file:///etc/passwd"><ead><archdesc level="file"><did><unittitle>x</unittitle></did></archdesc></ead>';
  const ok = importXml([{ name: "x.xml", root: parseXml(external) }]);
  assert.equal(rows(ok)[0].title, "x"); // the DTD is ignored, never read
  assert.throws(() => parseXml("<a>".repeat(300) + "</a>".repeat(300)), /nested more than/);
  assert.throws(() => parseXml("<ead><archdesc>"), /not well-formed/);
  assert.throws(() => importXml([{ name: "m.xml", root: parseXml("<mets><x/></mets>") }]), /not EAD, EAC-CPF or MARCXML.*METS and MODS are not read/);
  assert.throws(() => importXml([{ name: "e.xml", root: parseXml("<ead xmlns='urn:isbn:1-931666-22-9'><eadheader/></ead>") }]), /no <archdesc>/);
  // encodings: a declared ISO-8859-1 file and a UTF-16 file are decoded
  const latin = Uint8Array.from(Buffer.from('<?xml version="1.0" encoding="ISO-8859-1"?><a>caf\xe9</a>', "latin1"));
  assert.equal(parseXml(decodeXml(latin)).children[0], "café");
  const u16 = Uint8Array.from(Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from("<a>日本</a>", "utf16le")]));
  assert.equal(parseXml(decodeXml(u16)).children[0], "日本");
});

test("a mapped column that records.csv does not have is written to notes with its label; one it has is used", () => {
  // container and physloc point at the columns "container" and "location" (planned): without them, notes; with them, the column
  const r = importXml([xml("ead2002.xml")]);
  const header = r.files["records.csv"].split("\r\n")[0].split(",");
  assert.equal(header.includes("container"), hasColumn("container"));
  assert.equal(rows(r).some((x) => /Container: /.test(x.notes ?? "")), !hasColumn("container"));
});

test("containers: a type that repeats starts a new container, and our own EAD3 text does not double the type", () => {
  const ead = `<ead xmlns="http://ead3.archivists.org/schema/"><control><recordid>x</recordid></control><archdesc level="file"><did><unittitle>T</unittitle>
    <container localtype="box" containerid="SECRET">Box 3</container><container localtype="folder">Folder 12</container><container localtype="box">4</container>
  </did></archdesc></ead>`;
  const r = importXml([{ ...xml("ead3.xml"), root: parseXml(ead) }]);
  assert.equal(rows(r)[0].container, "Box 3, Folder 12; box 4");
});
