// EAD 2002 and EAC-CPF exports: content, privacy, the empty case, schema validation (when the schemas are at hand)
// and the round trip through the EAD importer.
//
// Schema validation needs xmllint and the two official schemas, which are not in the repository (they are downloaded):
//   EAD_SCHEMA_DIR=<folder with ead.xsd and cpf.xsd> npm test
// ead.xsd: https://www.loc.gov/ead/ead.xsd   cpf.xsd: https://eac.staatsbibliothek-berlin.de/schema/cpf.xsd
// Without the variable the validation tests are skipped (and say so).
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  csvToExport, decodeText, existDates, importXml, parseCsv, readSiteConfig, toEacCpf, toEacCpfParts, toEad2002, toEad3, toTable,
  RECORD_FIELD_COLUMNS, RECORD_OPTIONAL_COLUMNS,
} from "../src/index.ts";
import type { Agent, PublicExport } from "../src/index.ts";
// @ts-expect-error plain JavaScript beside the scripts
import { parseXml } from "../../../scripts/lib/xml.mjs";

const NOW = "2026-01-01T00:00:00Z";
const fixtureDir = new URL("../../../samples/fixture/", import.meta.url);
const schemaDir = process.env.EAD_SCHEMA_DIR;
const haveSchemas = !!schemaDir && existsSync(join(schemaDir, "ead.xsd")) && existsSync(join(schemaDir, "cpf.xsd")) && spawnSync("xmllint", ["--version"]).status !== null;

/** "ok" or the xmllint complaint. */
function validate(xsd: "ead.xsd" | "cpf.xsd", xml: string): string {
  const dir = mkdtempSync(join(tmpdir(), "xsd-"));
  try {
    const f = join(dir, "x.xml");
    writeFileSync(f, xml);
    const r = spawnSync("xmllint", ["--noout", "--schema", join(schemaDir!, xsd), f], { encoding: "utf8" });
    return r.status === 0 ? "ok" : (r.stderr || r.stdout).split("\n").slice(0, 6).join("\n");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const fixture = () => {
  const t = (n: string) => toTable(n, parseCsv(decodeText(readFileSync(new URL(n, fixtureDir))).text));
  const yml = readFileSync(new URL("site.yml", fixtureDir), "utf8");
  return csvToExport({ records: t("records.csv"), agents: t("agents.csv"), subjects: t("subjects.csv"), files: t("files.csv"), site: readSiteConfig(yml).site }, { now: NOW }).data;
};
const linksOf = (d: PublicExport, ids: Set<number>) => ({
  agents: d.recordAgents.filter((l) => ids.has(l.record_id)).map((l) => ({ record_id: l.record_id, role: l.role as "creator", agent: d.agents.find((a) => a.id === l.agent_id)! })),
  subjects: d.recordSubjects.filter((l) => ids.has(l.record_id)).map((l) => ({ record_id: l.record_id, subject: d.subjects.find((s) => s.id === l.subject_id)! })),
});
const ead2002Of = (d: PublicExport, rootId: number, extra: object = {}) => {
  const sub = d.records.filter((x) => x.root_id === rootId || x.id === rootId);
  return toEad2002({ records: sub, rootId, agencyName: "Agency", generatedAt: NOW, ...linksOf(d, new Set(sub.map((x) => x.id))), ...extra });
};

// A record that uses most fields: several dates and extents, containers with barcodes, all notes, a place, two languages.
const COLS = "id,level,identifier,title,date,date_begin,date_end,extent,creator_note,container,container_barcode,location,abstract,dimensions,physical_facet,material_specifics,legal_status,access_conditions,reproduction_conditions,preferred_citation,separated_material,file_plan,language,language_note,place,latitude,longitude,notes,archivist_note,rules_conventions,description_dates,creator,source,photographer,subjects,parent_id";
const RICH = [
  COLS,
  'R,collection,R,Rich collection,1900; 1950-1960,1900;1950,1900;1960,2 boxes; 1 map,Maker of the map,,,,A short summary.,,,,,Open,Copyright held,Cite as: R,Photos moved,By year,ja;en,Mostly Japanese,Example Town,35.5,139.5,A general note,Processed in 2026,DACS,2026-01-01,Example Office,Roe R,Poe E,Subject A;Subject B,',
  'R-1,file,R-1,Letters,1920,1920,1920,,,"Box 3, Folder 12; Box 4",BC-3;BC-4,Shelf A-4,,30 x 20 cm,Ink on paper,Scale 1:500,Held under licence,,,,,,,,,,,,,,,,,,,R',
  'R-2,file,R-2,Oddly boxed,,,,,,Cabinet 1; 箱3,,,,,,,,,,,,,,,,,,,,,,,,,,R',
].join("\n");
const ROLES = "roles:\n  photographer: Photographer\n";
const rich = (yml: string) => csvToExport({ records: toTable("records.csv", parseCsv(RICH)), site: readSiteConfig(yml).site }, { now: NOW });

test("EAD 2002: the elements of EAD 2002 for every field (not the EAD3 names)", () => {
  const r = rich(`name: T\npublish_locations: yes\n${ROLES}`);
  assert.deepEqual(r.errors, []);
  const root = r.data.records.find((x) => x.identifier === "R")!;
  const xml = ead2002Of(r.data, root.id);
  assert.match(xml, /<ead xmlns="urn:isbn:1-931666-22-9" /);
  assert.ok(!/<control>|<recordid>|<part>|containerid|localtype|<physdesc>[^<]*<\/physdesc>/.test(xml), "EAD3 constructs left in the EAD 2002 file");
  // two dates, each a <unitdate> with its own normal form; two extents in one <physdesc>
  assert.match(xml, /<unitdate type="inclusive" normal="1900">1900<\/unitdate>/);
  assert.match(xml, /<unitdate type="inclusive" normal="1950\/1960">1950-1960<\/unitdate>/);
  assert.match(xml, /<physdesc><extent>2 boxes<\/extent><extent>1 map<\/extent><\/physdesc>/);
  // containers: type and number apart, the levels of one container tied with parent=, the barcode in the label
  assert.match(xml, /<container id="r\d+c1" type="Box" label="mixed_materials \[BC-3\]">3<\/container>/);
  assert.match(xml, /<container parent="r\d+c1" type="Folder">12<\/container>/);
  assert.match(xml, /<container id="r\d+c2" type="Box" label="mixed_materials \[BC-4\]">4<\/container>/);
  assert.match(xml, /<container id="r\d+c1">Cabinet 1<\/container>/); // "Cabinet" is not a container word: the text as it is
  assert.match(xml, /<container id="r\d+c2">箱3<\/container>/);
  assert.match(xml, /<physloc>Shelf A-4<\/physloc>/);
  // physical description, notes
  assert.match(xml, /<physdesc><dimensions>30 x 20 cm<\/dimensions><physfacet>Ink on paper<\/physfacet><\/physdesc>/);
  assert.match(xml, /<materialspec>Scale 1:500<\/materialspec>/);
  assert.match(xml, /<abstract>A short summary\.<\/abstract>/);
  assert.match(xml, /<accessrestrict>\s*<legalstatus>Held under licence<\/legalstatus>\s*<\/accessrestrict>/); // legalstatus lives inside accessrestrict
  assert.match(xml, /<accessrestrict>\s*<p>Open<\/p>\s*<\/accessrestrict>/);
  for (const [tag, text] of [["userestrict", "Copyright held"], ["prefercite", "Cite as: R"], ["separatedmaterial", "Photos moved"], ["fileplan", "By year"], ["odd", "A general note"], ["processinfo", "Processed in 2026"]]) {
    assert.match(xml, new RegExp(`<${tag}>\\s*<p>${text}</p>\\s*</${tag}>`), tag);
  }
  // languages: coded and free text, creators with the role, other agents with role=, subjects, place
  assert.match(xml, /<langmaterial><language langcode="jpn"\/><language langcode="eng"\/>Mostly Japanese<\/langmaterial>/);
  assert.match(xml, /<origination label="creator"><persname>Example Office<\/persname><\/origination>|<origination label="creator"><corpname>Example Office<\/corpname><\/origination>/);
  assert.match(xml, /<origination><name>Maker of the map<\/name><\/origination>/);
  assert.match(xml, /role="source"[^>]*>Roe R</);
  assert.match(xml, /role="photographer"[^>]*>Poe E</);
  assert.match(xml, /<subject>Subject A<\/subject>/);
  assert.match(xml, /<geogname normal="geo:35.5,139.5">Example Town<\/geogname>/);
  // the collection's identifier, not its number in the site
  assert.match(xml, /<eadid>R<\/eadid>/);
  // the header: rules and the date of description of the root
  assert.match(xml, /<creation>2026-01-01<\/creation>\s*<descrules>DACS<\/descrules>/);
  assert.match(xml, /<publicationstmt><publisher>Agency<\/publisher><date normal="2026-01-01">2026-01-01<\/date><\/publicationstmt>/);
  // components nest under <dsc>, not <c01>
  assert.match(xml, /<dsc>\s*<c level="file" id="r\d+">/);
});

test("EAD 2002: barcodes and shelf locations stay out unless the site publishes locations", () => {
  const off = rich(`name: T\n${ROLES}`);
  const xml = ead2002Of(off.data, off.data.records.find((x) => x.identifier === "R")!.id);
  assert.ok(!/BC-3|BC-4|Shelf A-4|physloc|label="mixed_materials/.test(xml));
  assert.match(xml, /<container id="r\d+c1" type="Box">3<\/container>/); // the container itself is public
  const on = rich(`name: T\npublish_locations: yes\n${ROLES}`);
  assert.match(ead2002Of(on.data, on.data.records.find((x) => x.identifier === "R")!.id), /BC-3/);
});

test("EAD 2002: public files become <dao>, a repository goes in the root <did>; a record with nothing extra writes nothing extra", () => {
  const d = fixture();
  const root = d.records.find((x) => x.parent_id == null)!;
  const file = d.records.find((x) => x.root_id === root.id && d.digitalObjects.some((f) => f.record_id === x.id))!;
  const xml = ead2002Of(d, root.id, {
    repositoryName: "Repo & Co",
    files: [{ record_id: file.id, title: "Page <1>", mime: "image/jpeg", size: 1, url: "https://example.org/files/a b.jpg" }],
  });
  assert.match(xml, /<dao xlink:type="simple" xlink:href="https:\/\/example\.org\/files\/a b\.jpg" xlink:show="new" xlink:actuate="onRequest" xlink:title="Page &lt;1&gt;"\/>/);
  assert.match(xml, /<repository><corpname>Repo &amp; Co<\/corpname><\/repository>/);
  // a file with no title takes the title of its record
  assert.match(ead2002Of(d, root.id, { files: [{ record_id: root.id, title: null, mime: "image/png", size: 1, url: "https://example.org/f.png" }] }), new RegExp(`f\\.png"[^>]* xlink:title="${root.title}"/>`));
  // not given: no dao, no repository
  const plain = ead2002Of(d, root.id);
  assert.ok(!plain.includes("<dao") && !plain.includes("<repository>"));
  // empty case: a collection with only a title
  const bare = toEad2002({ records: [{ id: 1, parent_id: null, root_id: null, position: 0, level: "fonds", title: "Only a title" } as never], rootId: 1, agencyName: "A", generatedAt: NOW });
  assert.match(bare, /<archdesc level="fonds">\s*<did>\s*<unittitle>Only a title<\/unittitle>\s*<\/did>\s*<\/archdesc>/);
  assert.ok(!bare.includes("<dsc>") && !bare.includes("<profiledesc>"));
});

test("EAD 2002 and the EAD3 export agree on the dates (the shared date function was moved, not changed)", () => {
  const r = rich(`name: T\n${ROLES}`);
  const root = r.data.records.find((x) => x.identifier === "R")!;
  const e3 = toEad3({ records: r.data.records, rootId: root.id, agencyName: "A", generatedAt: NOW });
  const dates = (x: string) => [...x.matchAll(/<unitdate[^>]*normal="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(dates(ead2002Of(r.data, root.id)), dates(e3));
});

test("round trip: samples/fixture -> EAD 2002 -> import: what comes back and what does not", () => {
  const orig = fixture();
  const roots = orig.records.filter((r) => r.parent_id == null);
  const docs = roots.map((root) => ({ name: `${root.identifier}.xml`, root: parseXml(ead2002Of(orig, root.id)) }));
  const r = importXml(docs);
  const t = (n: string) => (r.files[n] ? toTable(n, parseCsv(r.files[n])) : null);
  const site = readSiteConfig(r.files["site.yml"]);
  assert.deepEqual(site.errors, []);
  const back = csvToExport({ records: t("records.csv")!, agents: t("agents.csv"), subjects: t("subjects.csv"), files: t("files.csv"), site: site.site }, { now: NOW });
  assert.deepEqual(back.errors, []);
  assert.deepEqual(back.warnings, []);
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
  // Lost: a line break inside a paragraph (XML cannot tell it from wrapping), the language code ("ja" is written as
  // the ISO 639-2/B code "jpn"), and the place with its coordinates (EAD 2002 has no element for coordinates; the importer
  // reads them only from EAD3 <geographiccoordinates>, so the place comes back as a subject).
  assert.deepEqual([...different].sort(), ["language", "latitude", "longitude", "place", "scope_content"]);
  // Agents: unlike EAD3, the creators of every level and the roles of the others come back.
  const link = (d: PublicExport) => new Set(d.recordAgents.map((l) => `${d.records.find((x) => x.id === l.record_id)!.title}|${l.role}|${d.agents.find((x) => x.id === l.agent_id)!.name}`));
  assert.deepEqual([...link(back.data)].sort(), [...link(orig)].sort());
  const terms = (d: PublicExport) => new Set(d.recordSubjects.map((l) => `${d.records.find((x) => x.id === l.record_id)!.title}|${d.subjects.find((x) => x.id === l.subject_id)!.term}`));
  const lostTerms = [...terms(orig)].filter((x) => !terms(back.data).has(x));
  assert.deepEqual(lostTerms, []);
});

test("round trip of a rich record: containers, processinfo types and legal status", () => {
  const r = rich(`name: T\npublish_locations: yes\n${ROLES}`);
  const sub = r.data.records;
  const root = sub.find((x) => x.identifier === "R")!;
  const imp = importXml([{ name: "r.xml", root: parseXml(ead2002Of(r.data, root.id)) }]);
  const t = toTable("records.csv", parseCsv(imp.files["records.csv"]));
  const row = (i: number) => Object.fromEntries(t.header.map((h, k) => [h, t.rows[i][k]]));
  assert.equal(row(1).container, "Box 3, Folder 12; Box 4");
  assert.equal(row(2).container, "Cabinet 1; 箱3");
  assert.equal(row(0).language_note, "Mostly Japanese");
  assert.equal(row(0).rules_conventions, "DACS");
  assert.equal(row(0).description_dates, "2026-01-01");
  assert.equal(row(0).abstract, "A short summary.");
  assert.equal(row(0).extent, "2 boxes;1 map");
  assert.equal(row(0).date_begin, "1900;1950");
  assert.equal(row(1).dimensions, "30 x 20 cm");
  // legal status: read back inside the access conditions (the importer has no separate path for it)
  assert.match(row(1).access_conditions + (row(1).legal_status ?? ""), /Held under licence/);
});

test("EAD 2002 validates against the Library of Congress schema", { skip: haveSchemas ? false : "set EAD_SCHEMA_DIR (ead.xsd, cpf.xsd) and xmllint" }, () => {
  const d = fixture();
  for (const root of d.records.filter((x) => x.parent_id == null)) assert.equal(validate("ead.xsd", ead2002Of(d, root.id)), "ok", `fixture ${root.identifier}`);
  for (const yml of [`name: T\n${ROLES}`, `name: T\npublish_locations: yes\n${ROLES}`]) {
    const r = rich(yml);
    assert.equal(validate("ead.xsd", ead2002Of(r.data, r.data.records.find((x) => x.identifier === "R")!.id, {
      repositoryName: "Repo", files: [{ record_id: r.data.records[1].id, title: "t", mime: null, size: null, url: "https://example.org/a.jpg" }],
    })), "ok");
  }
});

// ---- EAC-CPF

const agent = (o: Partial<Agent> = {}): Agent => ({ id: 7, kind: "person", name: "Doe, Jane", dates: null, description: null, authority_uri: null, ...o });

test("EAD 2002: the list notes (index, bibliography) are written with EAD 2002 names and come back", () => {
  const cell = (s: string) => `"${s}"`;
  const csv = `id,level,identifier,title,bibliography,index\nL,collection,L,Lists,${cell("Roe, A & B. 2001.\nPoe, C. 1999.")},${cell("Roe, Jane | Box 1; Box 2\nMaps\nPoe | p. 3")}\n`;
  const d = csvToExport({ records: toTable("records.csv", parseCsv(csv)), site: readSiteConfig("title: T\n").site }, { now: NOW }).data;
  const xml = ead2002Of(d, d.records[0].id);
  assert.match(xml, /<bibref>Roe, A &amp; B\. 2001\.<\/bibref>/);
  assert.match(xml, /<indexentry><name>Roe, Jane<\/name><ptrgrp><ref>Box 1<\/ref><ref>Box 2<\/ref><\/ptrgrp><\/indexentry>/);
  assert.doesNotMatch(xml, /<part>/);
  if (haveSchemas) assert.equal(validate("ead.xsd", xml), "ok");
  const back = toTable("records.csv", parseCsv(importXml([{ name: "l.xml", root: parseXml(xml) }]).files["records.csv"]));
  const at = (n: string) => back.rows[0][back.header.indexOf(n)];
  assert.equal(at("bibliography"), "Roe, A & B. 2001.\nPoe, C. 1999.");
  assert.equal(at("index"), "Roe, Jane | Box 1; Box 2\nMaps\nPoe | p. 3");
});

test("EAC-CPF: only the data of the model; the neutral values are the schema's own", () => {
  const xml = toEacCpf({
    agent: agent({ dates: "1880-1950", description: "A writer.\n\nSecond paragraph & more.", authority_uri: "https://example.org/auth/1", sort_name: "ドウ" }),
    records: [
      { role: "creator", title: "Papers", identifier: "MS 1", url: "https://example.org/records/1/" },
      { role: "subject", title: "About her", url: "https://example.org/records/2/" },
      { role: "photographer", title: "Photos", url: "https://example.org/records/3/" },
    ],
    agencyName: "Agency", generatedAt: NOW,
  });
  assert.match(xml, /<recordId>agent-7<\/recordId>\s*<maintenanceStatus>derived<\/maintenanceStatus>/);
  assert.match(xml, /<entityId>https:\/\/example\.org\/auth\/1<\/entityId>\s*<entityType>person<\/entityType>/);
  assert.match(xml, /<nameEntry><part>Doe, Jane<\/part><\/nameEntry>\s*<nameEntry localType="sort_name"><part>ドウ<\/part><\/nameEntry>/);
  assert.match(xml, /<existDates><dateRange><fromDate standardDate="1880">1880<\/fromDate><toDate standardDate="1950">1950<\/toDate><\/dateRange><\/existDates>/);
  assert.match(xml, /<biogHist><p>A writer\.<\/p><p>Second paragraph &amp; more\.<\/p><\/biogHist>/);
  assert.match(xml, /resourceRelationType="creatorOf" xlink:type="simple" xlink:href="https:\/\/example\.org\/records\/1\/"><relationEntry>Papers<\/relationEntry><relationEntry localType="identifier">MS 1<\/relationEntry>/);
  assert.match(xml, /resourceRelationType="subjectOf"/);
  assert.match(xml, /resourceRelationType="other"[^>]*><relationEntry>Photos<\/relationEntry><descriptiveNote><p>photographer<\/p>/);
  assert.ok(!/languageDeclaration|agencyCode|authorizedForm/.test(xml));
  assert.match(toEacCpf({ agent: agent({ kind: "corporate" }), records: [], agencyName: "A" }), /<entityType>corporateBody<\/entityType>/);
  assert.match(toEacCpf({ agent: agent({ kind: "family" }), records: [], agencyName: "A" }), /<entityType>family<\/entityType>/);
});

test("EAC-CPF: empty case (a name only) has no description and no relations; dates are kept as written when not ISO", () => {
  const xml = toEacCpf({ agent: agent(), records: [], agencyName: "A", generatedAt: NOW });
  assert.ok(!/<description>|<relations>|<entityId>|sort_name/.test(xml));
  assert.equal(existDates("1880"), '<existDates><date standardDate="1880">1880</date></existDates>');
  assert.equal(existDates("1880-"), '<existDates><dateRange><fromDate standardDate="1880">1880</fromDate></dateRange></existDates>');
  assert.equal(existDates("-1950-03"), '<existDates><dateRange><toDate standardDate="1950-03">1950-03</toDate></dateRange></existDates>');
  assert.equal(existDates("fl. 12th century"), "<existDates><date>fl. 12th century</date></existDates>");
  assert.equal(existDates("1880-1950 (approx.)"), "<existDates><date>1880-1950 (approx.)</date></existDates>");
});

test("EAC-CPF: combined files hold complete records and are cut by size", () => {
  const inputs = [1, 2, 3, 4].map((id) => ({ agent: agent({ id, name: `Agent ${id}` }), records: [], agencyName: "A", generatedAt: NOW }));
  const one = toEacCpfParts(inputs);
  assert.equal(one.length, 1);
  assert.equal((one[0].match(/<eac-cpf /g) ?? []).length, 4);
  const cut = toEacCpfParts(inputs, 2000);
  assert.ok(cut.length === 2);
  assert.equal(cut.reduce((n, p) => n + (p.match(/<eac-cpf /g) ?? []).length, 0), 4); // nothing lost or doubled
  assert.ok(cut.every((p) => Buffer.byteLength(p) < 2000));
  assert.equal(toEacCpfParts([]).length, 1); // no agents: one empty collection, never zero files
});

test("EAC-CPF validates against the SAA schema, alone and inside a combined file", { skip: haveSchemas ? false : "set EAD_SCHEMA_DIR (ead.xsd, cpf.xsd) and xmllint" }, () => {
  const d = fixture();
  for (const a of d.agents) {
    const records = d.recordAgents.filter((l) => l.agent_id === a.id).map((l) => ({ role: l.role, title: d.records.find((x) => x.id === l.record_id)!.title, url: "https://example.org/r/" }));
    assert.equal(validate("cpf.xsd", toEacCpf({ agent: a, records, agencyName: "Agency", generatedAt: NOW })), "ok", a.name);
  }
  const full = toEacCpf({ agent: agent({ dates: "1880-1950", description: "x", authority_uri: "https://example.org/a", sort_name: "y" }), records: [{ role: "other", title: "t", identifier: "i", url: "https://example.org/r/" }], agencyName: "A", generatedAt: NOW });
  assert.equal(validate("cpf.xsd", full), "ok");
  // each record of a combined file is complete: the first one, cut out, validates on its own
  const part = toEacCpfParts(d.agents.map((a) => ({ agent: a, records: [], agencyName: "A", generatedAt: NOW })))[0];
  const first = /<eac-cpf [^]*?<\/eac-cpf>/.exec(part)![0];
  assert.equal(validate("cpf.xsd", `<?xml version="1.0" encoding="UTF-8"?>\n${first}\n`), "ok");
});
