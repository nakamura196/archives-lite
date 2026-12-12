// Containers, locations and the extra note types: reading, the internal-field switch, EAD3, MARCXML, CSV round trip.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseCsv, toTable, readSiteConfig, csvToExport, exportToCsv, toEad3, toMarcXml, containerList, internalColumnIndexes,
  NOTE_EXTRA_FIELDS, exportToAspaceBulk,
} from "../src/index.ts";

const NOW = "2026-01-01T00:00:00Z";
const CSV = [
  "id,level,identifier,title,container,container_barcode,location,abstract,dimensions,physical_facet,material_specifics,legal_status,preferred_citation,separated_material,file_plan,parent_id",
  'C1,collection,C1,Collection,,,,A short summary.,,,,,,,,',
  'C1-1,file,C1-1,"Letters, 1900","Box 3, Folder 12; Box 4",BC-3;BC-4,Shelf A-4,,30 x 20 cm,Ink on paper,Scale 1:500,Held under licence,"Cite as: C1, Box 3","Photos moved to P1",By year,C1',
  "C1-2,file,C1-2,Maps,Box 10,,,,,,,,,,,C1",
  "C1-3,file,C1-3,Others,箱3,,,,,,,,,,,C1",
].join("\n");
const build = (yml: string) =>
  csvToExport({ records: toTable("records.csv", parseCsv(CSV)), site: readSiteConfig(yml).site }, { now: NOW });

test("containers and the eight extra notes are read; location and barcode are withheld by default", () => {
  const r = build("name: T\n");
  assert.deepEqual(r.errors, []);
  const f = r.data.records.find((x) => x.identifier === "C1-1")!;
  assert.equal(f.container, "Box 3, Folder 12; Box 4");
  assert.equal(f.dimensions, "30 x 20 cm");
  for (const k of NOTE_EXTRA_FIELDS) assert.ok(k in r.data.records.find((x) => x.identifier === "C1")! || k in f, k);
  assert.ok(!("location" in f) && !("container_barcode" in f));
  assert.ok(!JSON.stringify(r.data).includes("Shelf A-4") && !JSON.stringify(r.data).includes("BC-3"));
  assert.match(r.warnings.join("\n"), /column "location" has 1 value/);
  assert.match(r.warnings.join("\n"), /column "container_barcode" has 1 value/);
  // A record without them has no such keys.
  const plain = r.data.records.find((x) => x.identifier === "C1-2")!;
  assert.ok(!("dimensions" in plain) && !("location" in plain));
});

test("publish_locations: yes keeps location and barcode", () => {
  const r = build("name: T\npublish_locations: yes\n");
  const f = r.data.records.find((x) => x.identifier === "C1-1")!;
  assert.equal(f.location, "Shelf A-4");
  assert.equal(f.container_barcode, "BC-3;BC-4");
  assert.ok(!r.warnings.some((w) => /left out of the site/.test(w)));
  assert.match(readSiteConfig("publish_locations: maybe\n").errors.join(), /publish_locations must be yes or no/);
  assert.equal(readSiteConfig("name: T\n").site.publish_locations, false);
});

test("containerList splits at ';' and internalColumnIndexes finds location and barcode under any spelling", () => {
  assert.deepEqual(containerList(" Box 3 ;; Folder 12 "), ["Box 3", "Folder 12"]);
  assert.deepEqual(containerList(null), []);
  assert.deepEqual(internalColumnIndexes(["id", "location", "title", "container_barcode", "physicalobjectlocation", "barcode", "container"]), [1, 3, 4, 5]);
});

test("AtoM physical storage columns become container and location (physicalObjectType stays ignored)", () => {
  const t = toTable("records.csv", parseCsv("legacyId,title,levelOfDescription,physicalObjectName,physicalObjectLocation,physicalObjectType\n1,T,fonds,Box 1|Box 2,Shelf 1|Shelf 2,Box"));
  const on = csvToExport({ records: t, site: readSiteConfig("publish_locations: yes\n").site }, { now: NOW });
  assert.equal(on.data.records[0].container, "Box 1;Box 2");
  assert.equal(on.data.records[0].location, "Shelf 1; Shelf 2");
  assert.match(on.warnings.join("\n"), /ignored.*physicalobjecttype/);
  const off = csvToExport({ records: t, site: readSiteConfig("name: T\n").site }, { now: NOW });
  assert.equal(off.data.records[0].container, "Box 1;Box 2");
  assert.ok(!("location" in off.data.records[0]));
});

test("EAD3: container (localtype and containerid), physloc and the new notes", () => {
  const d = build("publish_locations: yes\n").data;
  const root = d.records.find((x) => x.parent_id == null)!;
  const xml = toEad3({ records: d.records, rootId: root.id, agencyName: "A", generatedAt: NOW });
  assert.match(xml, /<container localtype="box" containerid="BC-3">Box 3<\/container>/);
  assert.match(xml, /<container localtype="box" containerid="BC-4">Box 4<\/container>/);
  assert.match(xml, /<container localtype="folder">Folder 12<\/container>/);
  assert.match(xml, /<container localtype="box">Box 10<\/container>/);
  assert.match(xml, /<container>箱3<\/container>/);
  assert.match(xml, /<physloc>Shelf A-4<\/physloc>/);
  assert.match(xml, /<abstract>A short summary\.<\/abstract>/);
  assert.match(xml, /<physdesc localtype="dimensions">30 x 20 cm<\/physdesc>/);
  assert.match(xml, /<physdesc localtype="physfacet">Ink on paper<\/physdesc>/);
  assert.match(xml, /<materialspec>Scale 1:500<\/materialspec>/);
  for (const [tag, text] of [["legalstatus", "Held under licence"], ["prefercite", "Cite as: C1, Box 3"], ["separatedmaterial", "Photos moved to P1"], ["fileplan", "By year"]]) {
    assert.match(xml, new RegExp(`<${tag}>\\s*<p>${text}</p>\\s*</${tag}>`), tag);
  }
  // Without the opt-in neither physloc nor containerid is written.
  const off = build("name: T\n").data;
  const x2 = toEad3({ records: off.records, rootId: off.records[0].id, agencyName: "A", generatedAt: NOW });
  assert.ok(!x2.includes("physloc") && !x2.includes("containerid") && x2.includes("<container localtype=\"box\">Box 3</container>"));
});

test("MARCXML and ArchivesSpace sheet carry the new fields", () => {
  const d = build("publish_locations: yes\n").data;
  const f = d.records.find((x) => x.identifier === "C1-1")!;
  const marc = toMarcXml({ record: f, agencyName: "A", generatedAt: NOW } as never);
  assert.match(marc, /tag="500"[^]*Container: Box 3/);
  assert.match(marc, /tag="524"[^]*Cite as/);
  assert.match(marc, /tag="852"[^]*code="c">Shelf A-4/);
  const bulk = exportToAspaceBulk(d, { rootId: d.records[0].id });
  assert.match(bulk.csv.split("\n")[0], /n_prefercite/);
  assert.match(bulk.csv, /Shelf A-4/);
});

test("CSV round trip keeps the new columns, and an export without them writes no such columns", () => {
  const d = build("publish_locations: yes\n").data;
  const { files } = exportToCsv(d);
  const header = files["records.csv"].split("\n")[0];
  for (const c of ["container", "container_barcode", "location", "abstract", "file_plan"]) assert.ok(header.split(",").includes(c), c);
  const back = csvToExport({ records: toTable("records.csv", parseCsv(files["records.csv"])), site: readSiteConfig("publish_locations: yes\n").site }, { now: NOW });
  assert.deepEqual(back.errors, []);
  assert.equal(back.data.records.find((x) => x.identifier === "C1-1")!.location, "Shelf A-4");
  const plain = exportToCsv(build("name: T\n").data).files["records.csv"].split("\n")[0].split(",");
  assert.ok(!plain.includes("location") && !plain.includes("container_barcode") && plain.includes("container"));
});
