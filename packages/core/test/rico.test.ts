// RiC-O export: every rico: term must be declared in RiC-O 1.1, with the right kind
// (class after "a", datatype property with a literal, object property with an IRI).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { toRicoTurtle, toRicoRecordTurtle, toRicoAgentTurtle, typedDate, ttlString } from "../src/index.ts";
import type { Agent, ArchivalRecord, DigitalObject, Subject } from "../src/index.ts";

const terms = new Map(
  readFileSync(new URL("./fixtures/rico-1.1-terms.txt", import.meta.url), "utf8")
    .split("\n")
    .filter((l) => l && !l.startsWith("#"))
    .map((l) => l.split(" ") as [string, string]),
);

const rec = (o: Partial<ArchivalRecord> & { id: number; title: string }): ArchivalRecord => ({
  parent_id: null, root_id: null, position: 0, level: "item", identifier: null,
  date_expression: null, date_begin: null, date_end: null, extent: null, creator_note: null,
  scope_content: null, arrangement: null, access_conditions: null, reproduction_conditions: null,
  custodial_history: null, notes: null, published: 1, repository_id: null, created_at: "", updated_at: "", ...o,
});

const full = {
  date_expression: "明治42年", date_begin: "1909", date_end: "1912-03", extent: "1 冊", creator_note: "作成者の注記",
  scope_content: "範囲と内容\n\n2 段落目 \"引用\"", arrangement: "編成", access_conditions: "公開",
  reproduction_conditions: "要申請", custodial_history: "伝来", notes: "注記",
  acquisition_source: "受入元", appraisal: "評価", accruals: "追加予定", language: "jpn;en", physical_characteristics: "虫損",
  finding_aids: "目録", originals_location: "原本", copies_location: "複製", related_materials: "関連", publication_note: "文献",
  archivist_note: "記述者", place: "東京", latitude: 35.68, longitude: 139.76,
};
const records = [
  rec({ id: 1, title: "資料群", level: "fonds", identifier: "F-1", repository_id: 9, ...full }),
  rec({ id: 2, title: "シリーズ", level: "series", parent_id: 1, root_id: 1, position: 0 }),
  rec({ id: 3, title: "ファイル", level: "file", parent_id: 1, root_id: 1, position: 1, date_begin: "1920-01-02", date_end: "1920-01-02" }),
  rec({ id: 4, title: "文書", level: "item", parent_id: 2, root_id: 1, identifier: "F-1-1-1" }),
  rec({ id: 5, title: "附属", level: "item", parent_id: 4, root_id: 1 }),
  rec({ id: 6, title: "小群", level: "subfonds", parent_id: 1, root_id: 1, position: 2 }),
];
const agent = (id: number, kind: Agent["kind"], authority_uri: string | null = null): Agent =>
  ({ id, kind, name: `名${id}`, dates: id === 1 ? "1836-1916" : null, description: id === 1 ? "略歴" : null, authority_uri });
const subject = (id: number, authority_uri: string | null): Subject => ({ id, term: `件名${id}`, scheme: null, authority_uri });
const file = (id: number, record_id: number, mime: string): DigitalObject =>
  ({ id, record_id, position: id, title: `画像${id}`, r2_key: `k/${id}.jpg`, url: null, mime, size: 1, published: 1 });

const ttl = toRicoTurtle({
  records,
  rootId: 1,
  base: "https://example.org/rico/",
  generatedAt: "2026-12-10T00:00:00Z",
  repository: { id: 9, code: "DEMO", name: "Demo Archives", published: 1 },
  agents: [
    { record_id: 1, role: "creator", agent: agent(1, "person", "https://www.wikidata.org/entity/Q1") },
    { record_id: 2, role: "subject", agent: agent(2, "corporate") },
    { record_id: 3, role: "source", agent: agent(3, "family", "not a uri") },
  ],
  subjects: [
    { record_id: 1, subject: subject(1, "http://id.loc.gov/authorities/subjects/sh1") },
    { record_id: 4, subject: subject(2, null) },
  ],
  files: [
    { d: file(1, 4, "image/jpeg"), url: "https://example.org/files/k/1.jpg", manifest: "https://example.org/iiif/3/4/manifest.json" },
    { d: file(2, 4, "application/pdf"), url: "https://example.org/files/k/2.pdf" },
  ],
});

/** Triples of this exporter's own layout: a subject line, then "    p o ;" lines, the last ending in " .". */
function triples(s: string): { s: string; p: string; o: string }[] {
  const out: { s: string; p: string; o: string }[] = [];
  let subj = "";
  for (const line of s.split("\n")) {
    if (!line || line.startsWith("#") || line.startsWith("@")) continue;
    if (!line.startsWith(" ")) {
      subj = line;
      continue;
    }
    const m = /^ {4}(\S+) (.*) [;.]$/.exec(line);
    assert.ok(m, `unexpected line: ${line}`);
    out.push({ s: subj, p: m[1], o: m[2] });
  }
  return out;
}
const all = triples(ttl);
const has = (s: string, p: string, o: string) => all.some((t) => t.s === s && t.p === p && t.o === o);
const R = (id: number | string) => `<recordResource/${id}>`;
const I = (id: string) => `<instantiation/${id}>`;

test("every rico: term is declared in RiC-O 1.1 with the right kind", () => {
  const used = new Set<string>();
  for (const t of all) {
    if (t.p === "a") {
      const name = t.o.replace(/^rico:/, "");
      assert.equal(terms.get(name), "Class", `class ${t.o}`);
      used.add(name);
      continue;
    }
    if (!t.p.startsWith("rico:")) continue;
    const name = t.p.slice(5);
    const kind = terms.get(name);
    assert.ok(kind, `rico:${name} is not in RiC-O 1.1`);
    if (kind === "DatatypeProperty") assert.match(t.o, /^"/, `rico:${name} needs a literal`);
    else assert.equal(kind, "ObjectProperty", `rico:${name}`);
    if (kind === "ObjectProperty") assert.match(t.o, /^</, `rico:${name} needs an IRI`);
    used.add(name);
  }
  // Every term that appears anywhere (also inside text) is declared.
  for (const m of ttl.matchAll(/rico:([A-Za-z]+)/g)) assert.ok(terms.has(m[1]), `rico:${m[1]}`);
  assert.ok(used.size >= 30, `only ${used.size} terms exercised`);
});

test("levels map to rico-converter's classes and record set types", () => {
  assert.ok(has(R(1), "a", "rico:RecordSet"));
  assert.ok(has(R(1), "rico:hasRecordSetType", "<https://www.ica.org/standards/RiC/vocabularies/recordSetTypes#Fonds>"));
  assert.ok(has(R(2), "rico:hasRecordSetType", "<https://www.ica.org/standards/RiC/vocabularies/recordSetTypes#Series>"));
  assert.ok(has(R(3), "rico:hasRecordSetType", "<https://www.ica.org/standards/RiC/vocabularies/recordSetTypes#File>"));
  assert.ok(has(R(4), "a", "rico:Record"));
  assert.ok(has(R(6), "a", "rico:RecordSet"));
  assert.ok(!all.some((t) => t.s === R(6) && t.p === "rico:hasRecordSetType"));
});

test("hierarchy and sequence", () => {
  assert.ok(has(R(2), "rico:isDirectlyIncludedIn", R(1)));
  assert.ok(has(R(1), "rico:directlyIncludes", R(2)));
  assert.ok(has(R(3), "rico:directlyFollowsInSequence", R(2)));
  assert.ok(has(R(2), "rico:directlyPrecedesInSequence", R(3)));
  // Below an item: constituents, not inclusion.
  assert.ok(has(R(5), "rico:isOrWasConstituentOf", R(4)));
  assert.ok(has(R(4), "rico:hasOrHadConstituent", R(5)));
});

test("fields, dates and the choices C1-C8", () => {
  assert.ok(has(R(1), "rico:identifier", '"F-1"')); // C1
  assert.ok(has(I("1-i1"), "rico:identifier", '"F-1"'));
  assert.ok(has(R(1), "rico:beginningDate", '"1909"^^xsd:gYear'));
  assert.ok(has(R(1), "rico:endDate", '"1912-03"^^xsd:gYearMonth'));
  assert.ok(has(R(1), "rico:date", '"明治42年"@ja'));
  assert.ok(has(R(3), "rico:date", '"1920-01-02"^^xsd:date'));
  assert.ok(has(R(1), "rico:scopeAndContent", '"範囲と内容\\n\\n2 段落目 \\"引用\\""@ja'));
  assert.ok(has(R(1), "rico:generalDescription", '"注記"@ja')); // C2
  assert.ok(has(R(1), "rico:hasOrHadHolder", "<agent/repository-DEMO>")); // C3
  assert.ok(has(I("1-i1"), "rico:instantiationExtent", '"1 冊"@ja'));
  assert.ok(has(I("1-i1"), "rico:history", '"伝来"@ja'));
  assert.ok(has(R(1), "rico:hasOrganicProvenance", "<agent/1>"));
  assert.ok(has(R(2), "rico:hasOrHadSubject", "<agent/2>"));
  assert.ok(has(R(3), "rico:hasOrHadHolder", "<agent/3>")); // C6
  assert.ok(has("<agent/1>", "rico:date", '"1836-1916"@ja')); // C5
  assert.ok(has("<agent/1>", "owl:sameAs", "<https://www.wikidata.org/entity/Q1>"));
  assert.ok(!all.some((t) => t.s === "<agent/3>" && t.p === "owl:sameAs")); // not a URI: dropped
  assert.ok(has(R(4), "rico:hasOrHadSubject", "<thing/2>")); // C7
  assert.ok(has("<thing/2>", "a", "rico:Concept"));
  assert.ok(has("<thing/1>", "owl:sameAs", "<http://id.loc.gov/authorities/subjects/sh1>"));
});

test("digital files follow rico-converter's daogrp", () => {
  assert.ok(has(R(4), "rico:hasOrHadDigitalInstantiation", I("4-i2")));
  assert.ok(has(I("4-i2"), "rico:isOrWasDigitalInstantiationOf", R(4)));
  assert.ok(has(I("4-i1"), "rico:hasOrHadDerivedInstantiation", I("4-i3")));
  assert.ok(has(I("4-i3"), "rico:isOrWasDerivedFromInstantiation", I("4-i1")));
  assert.ok(has(I("4-i2"), "rdfs:seeAlso", "<https://example.org/iiif/3/4/manifest.json>")); // C8
  assert.ok(has(I("4-i3"), "dc:format", '"application/pdf"'));
});

test("typedDate and ttlString", () => {
  assert.equal(typedDate("1909"), '"1909"^^xsd:gYear');
  assert.equal(typedDate("明治"), null);
  assert.equal(ttlString('a"b\\c\nd'), '"a\\"b\\\\c\\nd"');
});

test("level collection (ArchivesSpace) is a RecordSet of type Collection", () => {
  const t = toRicoTurtle({ records: [rec({ id: 1, title: "コレクション", level: "collection" })], rootId: 1, base: "https://example.org/rico/" });
  assert.match(t, /recordSetTypes#Collection>/);
  assert.doesNotMatch(t, /recordSetTypes#Fonds>/);
});

test("optional ISAD(G) fields and the place (C10, C11)", () => {
  assert.ok(has(R(1), "rico:accruals", '"追加予定"@ja'));
  for (const v of ["目録", "原本", "複製", "関連", "文献"]) assert.ok(has(R(1), "rico:generalDescription", `"${v}"@ja`), v);
  assert.ok(has(R(1), "rico:hasOrHadSomeMembersWithLanguage", "<language/jpn>"));
  assert.ok(has(R(1), "rico:hasOrHadSomeMembersWithLanguage", "<language/eng>")); // ISO 639-1 en -> eng
  assert.ok(has("<language/jpn>", "owl:sameAs", "<http://id.loc.gov/vocabulary/iso639-2/jpn>"));
  for (const v of ["受入元", "評価", "記述者"]) assert.ok(has(I("1-i1"), "rico:history", `"${v}"@ja`), v);
  assert.ok(has(I("1-i1"), "rico:physicalCharacteristicsNote", '"虫損"@ja'));
  assert.ok(has(R(1), "rico:isAssociatedWithPlace", "<place/1>"));
  assert.ok(has("<place/1>", "rico:hasOrHadPhysicalLocation", "<physicalLocation/1>"));
  assert.ok(has("<coordinates/1>", "rico:latitude", '"35.68"^^xsd:decimal'));
  // An item has languages, not members with languages; accruals only on record sets.
  const t = toRicoTurtle({ records: [rec({ id: 1, title: "文書", language: "jpn", accruals: "x" })], rootId: 1, base: "https://example.org/rico/" });
  assert.match(t, /rico:hasOrHadLanguage <language\/jpn>/);
  assert.doesNotMatch(t, /rico:accruals/);
});

function checkRicoTerms(turtle: string) {
  for (const t of triples(turtle)) {
    if (t.p === "a") {
      assert.equal(terms.get(t.o.replace(/^rico:/, "")), "Class", `class ${t.o}`);
      continue;
    }
    if (!t.p.startsWith("rico:")) continue;
    const name = t.p.slice(5);
    const kind = terms.get(name);
    assert.ok(kind, `rico:${name} is not in RiC-O 1.1`);
    if (kind === "DatatypeProperty") assert.match(t.o, /^"/, `rico:${name} needs a literal`);
    else {
      assert.equal(kind, "ObjectProperty", `rico:${name}`);
      assert.match(t.o, /^</, `rico:${name} needs an IRI`);
    }
  }
}

test("toRicoRecordTurtle writes the record, its instantiations, and only rdfs:label for linked IRIs", () => {
  const repo = { id: 9, code: "DEMO", name: "Demo Archives", published: 1 };
  const r1Ttl = toRicoRecordTurtle({
    record: records[0],
    children: [records[1], records[2], records[5]],
    agents: [{ role: "creator", agent: agent(1, "person", "https://www.wikidata.org/entity/Q1") }],
    subjects: [subject(1, "http://id.loc.gov/authorities/subjects/sh1")],
    repository: repo,
    base: "https://example.org/rico/",
    generatedAt: "2026-12-10T00:00:00Z",
  });
  checkRicoTerms(r1Ttl);
  assert.match(r1Ttl, /^@base <https:\/\/example\.org\/rico\/> \.$/m);
  const r1Triples = triples(r1Ttl);
  // Own record and -i1 triples match the collection graph exactly.
  for (const subj of [R(1), I("1-i1")]) {
    assert.deepEqual(
      r1Triples.filter((t) => t.s === subj),
      all.filter((t) => t.s === subj),
      `triples for ${subj} match collection graph`,
    );
  }
  // Linked IRIs get only rdfs:label, not full descriptions or coordinates.
  for (const [iriRef, labelLit] of [
    [R(2), '"シリーズ"@ja'],
    [R(3), '"ファイル"@ja'],
    [R(6), '"小群"@ja'],
    ["<agent/1>", '"名1"@ja'],
    ["<agent/repository-DEMO>", '"Demo Archives"@ja'],
    ["<thing/1>", '"件名1"@ja'],
    ["<language/jpn>", '"jpn"'],
    ["<language/eng>", '"eng"'],
    ["<place/1>", '"東京"@ja'],
  ]) {
    assert.deepEqual(r1Triples.filter((t) => t.s === iriRef), [{ s: iriRef, p: "rdfs:label", o: labelLit }], `label only for ${iriRef}`);
  }
  assert.ok(!r1Triples.some((t) => t.s === "<coordinates/1>" || t.s === "<physicalLocation/1>" || t.s === "<agentName/1>"));

  // Non-root record with parent, child, subject and digital instantiations.
  const r4Ttl = toRicoRecordTurtle({
    record: records[3],
    parent: records[1],
    children: [records[4]],
    subjects: [subject(2, null)],
    files: [
      { d: file(1, 4, "image/jpeg"), url: "https://example.org/files/k/1.jpg", manifest: "https://example.org/iiif/3/4/manifest.json" },
      { d: file(2, 4, "application/pdf"), url: "https://example.org/files/k/2.pdf" },
    ],
    base: "https://example.org/rico/",
    generatedAt: "2026-12-10T00:00:00Z",
  });
  checkRicoTerms(r4Ttl);
  const r4Triples = triples(r4Ttl);
  for (const subj of [R(4), I("4-i1"), I("4-i2"), I("4-i3")]) {
    assert.deepEqual(
      r4Triples.filter((t) => t.s === subj),
      all.filter((t) => t.s === subj),
      `triples for ${subj} match collection graph`,
    );
  }
  assert.deepEqual(r4Triples.filter((t) => t.s === R(2)), [{ s: R(2), p: "rdfs:label", o: '"シリーズ"@ja' }]);
  assert.deepEqual(r4Triples.filter((t) => t.s === R(5)), [{ s: R(5), p: "rdfs:label", o: '"附属"@ja' }]);
  assert.deepEqual(r4Triples.filter((t) => t.s === "<thing/2>"), [{ s: "<thing/2>", p: "rdfs:label", o: '"件名2"@ja' }]);
});

test("toRicoAgentTurtle writes the agent and its AgentName matching the collection graph", () => {
  const a1Ttl = toRicoAgentTurtle({
    agent: agent(1, "person", "https://www.wikidata.org/entity/Q1"),
    base: "https://example.org/rico/",
    generatedAt: "2026-12-10T00:00:00Z",
  });
  checkRicoTerms(a1Ttl);
  assert.match(a1Ttl, /^@base <https:\/\/example\.org\/rico\/> \.$/m);
  const a1Triples = triples(a1Ttl);
  for (const subj of ["<agent/1>", "<agentName/1>"]) {
    assert.deepEqual(
      a1Triples.filter((t) => t.s === subj),
      all.filter((t) => t.s === subj),
      `triples for ${subj} match collection graph`,
    );
  }
});
