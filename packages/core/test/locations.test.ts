// Shelves and free space: locations.csv, container_sizes.csv, the staff report and the build warnings.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseCsv, toTable, readSiteConfig, csvToExport, buildShelfReport, containerType, entryLocation, shelvesCsv, containersCsv, reportHtml,
} from "../src/index.ts";

const t = (name: string, text: string) => toTable(name, parseCsv(text));
const RECORDS = [
  "id,level,identifier,title,parent_id,container,container_barcode,location",
  "C1,collection,C1,Fonds,,,,",
  'C1-1,file,C1-1,Letters,C1,"Box 1, Folder 1",BC-1,Stack A',
  'C1-2,file,C1-2,Maps,C1,"Box 1, Folder 2",BC-1,Stack A',
  "C1-3,file,C1-3,Diaries,C1,Box 2,,Stack B",
  "C1-4,file,C1-4,Diaries 2,C1,Box 2,,Stack A",
  "C1-5,file,C1-5,Photos,C1,Roll 4,,Stack Z",
  "C1-6,file,C1-6,Misc,C1,Box 3,,",
  "C1-7,file,C1-7,Two,C1,Box 4; Box 5,,A;B;C",
  "C2,collection,C2,Other,,,,",
  "C2-1,file,C2-1,Same label other fonds,C2,Box 2,,Stack B",
].join("\n");
const LOCATIONS = "code,label,capacity\nStack A,Main building / Room 2 / Stack A,300\nStack B,Main building / Room 2 / Stack B,1000\nStack C,Empty,500\n";
const SIZES = "type,width\nBox,100\n";
const report = (loc: string | null = LOCATIONS, sizes: string | null = SIZES, rec = RECORDS) =>
  buildShelfReport({ records: t("records.csv", rec), locations: loc ? t("locations.csv", loc) : null, containerSizes: sizes ? t("container_sizes.csv", sizes) : null });

test("a container shared by many records is counted once; free space = capacity - widths", () => {
  const r = report();
  assert.deepEqual(r.errors, []);
  const a = r.shelves.find((s) => s.code === "Stack A")!;
  assert.equal(a.containers.length, 1, "Box 1 holds two records and is one container");
  assert.deepEqual([a.used, a.free], [100, 200]);
  const b = r.shelves.find((s) => s.code === "Stack B")!;
  assert.equal(b.containers.length, 2, "Box 2 of C1 and Box 2 of C2 are different containers (no barcode: named per collection)");
  assert.deepEqual([b.used, b.free], [200, 800]);
  assert.deepEqual([r.shelves.find((s) => s.code === "Stack C")!.free, r.containers], [500, 7]);
});

test("containers without a location, unknown codes, two locations, unpaired locations, unknown widths", () => {
  const r = report();
  assert.deepEqual(r.noLocation.map((f) => f.name), ["Box 3", "Box 4", "Box 5"]);
  assert.deepEqual(r.unknownCodes.map((u) => [u.code, u.containers.map((f) => f.name)]), [["Stack Z", ["Roll 4"]]]);
  assert.deepEqual(r.conflicts.map((f) => [f.name, f.codes]), [["Box 2", ["Stack B", "Stack A"]]]);
  assert.equal(r.mismatches.length, 1);
  assert.match(r.mismatches[0], /3 locations for 2 containers/);
  assert.deepEqual(r.unknownTypes, ["Roll"]);
  // The conflicting container is counted once, on the first location.
  assert.equal(r.shelves.find((s) => s.code === "Stack A")!.containers.some((f) => f.name === "Box 2"), false);
});

test("an unknown width is reported as unknown, not guessed", () => {
  const r = report(LOCATIONS, null);
  const a = r.shelves.find((s) => s.code === "Stack A")!;
  assert.deepEqual([a.used, a.unknownSize, a.free], [0, 1, 300]);
  assert.match(shelvesCsv(r), /Stack A,.*,300,1,0,1,300,free_at_most/);
  const none = report(null, null);
  assert.equal(none.shelves.find((s) => s.code === "Stack A")!.free, null, "no capacity: free space unknown");
  assert.equal(none.unknownCodes.length, 0, "without locations.csv no code is unknown");
  assert.match(shelvesCsv(none), /unknown_capacity/);
});

test("over capacity; a barcode identifies a container across collections", () => {
  const rec = "id,title,parent_id,container,container_barcode,location\nA,a,,Box 1,BC,S\nB,b,,Box 9,BC,S\nC,c,,Box 2,,S\nD,d,,Box 3,,S\n";
  const r = report("code,capacity\nS,250\n", SIZES, rec);
  const s = r.shelves[0];
  assert.equal(s.containers.length, 3, "A and B share a barcode: one container");
  assert.deepEqual([s.used, s.free], [300, -50]);
  assert.match(shelvesCsv(r), /over_capacity/);
});

test("containerType and entryLocation", () => {
  assert.deepEqual(["Box 10", "箱3", "Box3A", "Box 3, Folder 12", "Roll"].map((x) => containerType(x.split(",")[0])), ["Box", "箱", "Box", "Box", "Roll"]);
  assert.equal(entryLocation("A", 2, 1), "A");
  assert.equal(entryLocation("A;B", 2, 1), "B");
  assert.equal(entryLocation("A;B;C", 2, 1), null);
  assert.equal(entryLocation("", 2, 0), null);
});

test("malformed locations.csv and container_sizes.csv are errors; empty input gives an empty report", () => {
  const bad = report("code,label,capacity,room\nA,x,12 m\nA,y,5\n,z,\n", "type,width\nBox,wide\nBox,5\n");
  const e = bad.errors.join("\n");
  assert.match(e, /unknown column "room"/);
  assert.match(e, /capacity: "12 m" is not a length in millimetres/);
  assert.match(e, /same code as row 2/);
  assert.match(e, /locations.csv row 4, column code: empty/);
  assert.match(e, /width: "wide"/);
  const empty = report(null, null, "id,title\nA,a\n");
  assert.deepEqual([empty.containers, empty.shelves.length, empty.noLocation.length, empty.errors], [0, 0, 0, []]);
  assert.ok(reportHtml(empty).includes("noindex"));
  assert.equal(containersCsv(empty).trim().split("\r\n").length, 1);
});

const build = (yml: string, loc: string | null = LOCATIONS, sizes: string | null = SIZES) =>
  csvToExport({ records: t("records.csv", RECORDS), locations: loc ? t("locations.csv", loc) : null, containerSizes: sizes ? t("container_sizes.csv", sizes) : null, site: readSiteConfig(yml).site }, { now: "2026-01-01T00:00:00Z" });

test("the build warns with counts only (no code, label or capacity), and only when the files exist", () => {
  const r = build("name: T\n");
  assert.deepEqual(r.errors, []);
  const w = r.warnings.join("\n");
  assert.match(w, /3 of 7 container\(s\) have no location/);
  assert.match(w, /1 location code\(s\) used by records are not in locations.csv/);
  assert.match(w, /1 container\(s\) are given more than one location/);
  assert.match(w, /3 locations for 2 containers/);
  for (const secret of ["Stack", "Main building", "Room 2", "BC-1"]) assert.ok(!w.includes(secret), secret);
  assert.match(build("name: T\n", LOCATIONS, null).warnings.join("\n"), /2 shelf\(ves\) with a capacity hold containers of unknown width/);
  // No locations.csv, no container_sizes.csv: no shelf warning at all (sites that do not use the feature are unchanged).
  const none = build("name: T\n", null, null);
  assert.ok(!none.warnings.some((x) => /container\(s\)|location code/.test(x)));
  assert.equal(JSON.stringify(none.data), JSON.stringify(build("name: T\n").data), "the export is the same with or without the shelf files");
});

test("export.json carries shelf labels only with publish_locations, and never a capacity", () => {
  const off = build("name: T\n");
  assert.ok(!("locations" in off.data));
  assert.ok(!/Main building|Stack|capacity|300|BC-1/.test(JSON.stringify(off.data)));
  const on = build("name: T\npublish_locations: yes\n");
  assert.deepEqual(on.data.locations, [
    { code: "Stack A", label: "Main building / Room 2 / Stack A" },
    { code: "Stack B", label: "Main building / Room 2 / Stack B" },
  ]);
  assert.ok(!/capacity|"300"|1000/.test(JSON.stringify(on.data.locations)));
});

test("a barcode typed on one record only: the rows of the same box without it are not a second box", () => {
  const rec = (second: string) => `id,title,parent_id,container,container_barcode,location\nA,a,,,,\n1,b,A,Box 1,,S\n2,c,A,Box 1,B001,S\n3,d,A,Box 1,${second},S\n`;
  const run = (second: string) => buildShelfReport({
    records: toTable("records.csv", parseCsv(rec(second))),
    locations: toTable("locations.csv", parseCsv("code,label,capacity\nS,s,900\n")),
    containerSizes: toTable("container_sizes.csv", parseCsv("type,width\nBox,100\n")),
  });
  assert.deepEqual([run("").containers, run("").shelves[0].free], [1, 800]);
  assert.equal(run("B002").containers, 3, "two barcodes for one name: the row without a barcode is not guessed");
});
