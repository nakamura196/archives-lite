// scripts/build-from-csv.mjs on samples/fixture, offline (no network in tests).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, existsSync, cpSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { buildFromCsv } from "../build-from-csv.mjs";
import { readXlsx } from "../lib/xlsx.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const fixture = join(here, "..", "..", "samples", "fixture");
const tmp = () => mkdtempSync(join(tmpdir(), "csv-build-"));
const quiet = async (fn) => {
  const { log, warn, error } = console;
  console.log = console.warn = console.error = () => {};
  try {
    return await fn();
  } finally {
    Object.assign(console, { log, warn, error });
  }
};
const build = (src, out, files, extra = []) => quiet(() => buildFromCsv([src, "--out", out, "--files-dir", files, "--offline", ...extra]));
const readExport = (out) => JSON.parse(readFileSync(join(out, "export.json"), "utf8"));

test("builds the fixture: export.json, local images copied, public rows offered as UTF-8 CSV", async () => {
  const out = tmp();
  const files = tmp();
  const r = await build(fixture, out, files);
  assert.equal(r.ok, true);
  const d = readExport(out);
  assert.equal(d.format, "archives-lite-public-export");
  assert.equal(d.records.length, 18);
  assert.ok(existsSync(join(files, "images", "town-hall.png")));
  const local = d.digitalObjects.find((o) => o.r2_key === "images/town-hall.png");
  assert.deepEqual([local.width, local.height, local.size > 0], [320, 240, true]);
  assert.deepEqual(d.download, { records: "download/records.csv", agents: "download/agents.csv", subjects: "download/subjects.csv", files: "download/files.csv" });
  const csv = readFileSync(join(out, "download", "records.csv"), "utf8");
  assert.ok(csv.startsWith("﻿id,"));
  assert.ok(!csv.includes("KASO-3"), "unpublished rows are not offered for download");
  assert.ok(csv.includes("KASO-2-002-03"));
  assert.ok(existsSync(join(out, "id-map.json")));
});

test("a rebuild keeps record numbers when rows are inserted (id-map.json)", async () => {
  const src = tmp();
  cpSync(fixture, src, { recursive: true });
  const out = tmp();
  const files = tmp();
  await build(src, out, files);
  const before = new Map(readExport(out).records.map((r) => [r.identifier + r.title, r.id]));
  const lines = readFileSync(join(src, "records.csv"), "utf8").split("\n");
  lines.splice(1, 0, "NEW,,collection,NEW,新しい行,,,,,,,,,,,,,,1");
  writeFileSync(join(src, "records.csv"), lines.join("\n"));
  await build(src, out, files);
  const after = readExport(out).records;
  for (const r of after) if (before.has(r.identifier + r.title)) assert.equal(r.id, before.get(r.identifier + r.title));
  assert.equal(after.find((r) => r.identifier === "NEW").id, 21); // after the 20 numbers already given
  rmSync(src, { recursive: true });
});

test("Shift_JIS and .xlsx sources give the same records as the UTF-8 CSV", async () => {
  const files = tmp();
  const outUtf8 = tmp();
  await build(fixture, outUtf8, files);
  const base = readExport(outUtf8).records.map((r) => [r.id, r.parent_id, r.level, r.title, r.date_begin]);

  const sjisDir = tmp();
  cpSync(fixture, sjisDir, { recursive: true });
  cpSync(join(fixture, "records-sjis.csv"), join(sjisDir, "records.csv"));
  const outSjis = tmp();
  const r = await build(sjisDir, outSjis, files);
  assert.equal(r.ok, true);
  const sjis = readExport(outSjis).records.map((r) => [r.id, r.parent_id, r.level, r.title.replace(/～/g, "〜"), r.date_begin]);
  assert.deepEqual(sjis, base);
  // The download copy is UTF-8 even when the source was Shift_JIS.
  assert.ok(readFileSync(join(outSjis, "download", "records.csv"), "utf8").includes("架空町役場文書"));

  const outX = tmp();
  const rx = await build(join(fixture, "records.xlsx"), outX, files);
  assert.equal(rx.ok, true);
  assert.deepEqual(readExport(outX).records.map((r) => [r.id, r.parent_id, r.level, r.title, r.date_begin]), base);
  assert.equal(readExport(outX).digitalObjects.length, readExport(outUtf8).digitalObjects.length);
});

test("readXlsx reads every sheet of the fixture workbook", () => {
  const sheets = readXlsx(readFileSync(join(fixture, "records.xlsx")));
  assert.deepEqual(sheets.map((s) => s.name), ["records", "agents", "subjects", "files"]);
  assert.equal(sheets[0].rows.length, 21);
  assert.match(sheets[0].rows[1][9], /\n2 行目/); // a line break inside a cell
});

test("errors stop the build and nothing is written", async () => {
  const src = tmp();
  writeFileSync(join(src, "records.csv"), "id,parent_id,level,title,image\nA,,fonds,T,missing.jpg\nA,,fonds,T2,\n");
  const out = tmp();
  const r = await build(src, out, tmp());
  assert.equal(r.ok, false);
  assert.ok(r.errors.some((e) => /same id as row 2/.test(e)));
  assert.ok(r.errors.some((e) => /missing\.jpg" not found/.test(e)));
  assert.ok(!existsSync(join(out, "export.json")));
});

test("local images go beside export.json by default; --aspace-bulk writes the ArchivesSpace spreadsheet", async () => {
  const out = tmp();
  const bulk = join(tmp(), "bulk.csv");
  const r = await quiet(() => buildFromCsv([fixture, "--out", out, "--offline", "--aspace-bulk", bulk, "--aspace-root", "1"]));
  assert.equal(r.ok, true);
  assert.ok(existsSync(join(out, "files", "images", "town-hall.png")));
  const text = readFileSync(bulk, "utf8");
  assert.ok(text.startsWith("﻿ArchivesSpace field code"));
  assert.ok(text.includes("n_phystech"));
});

test("location and container_barcode stay out of export.json and the download copy unless publish_locations is set", async () => {
  const src = tmp();
  writeFileSync(join(src, "records.csv"), "id,level,title,container,Container_Barcode,LOCATION\nA,fonds,Fonds,Box 1,BC-SECRET,Shelf-SECRET\n");
  const run = async (yml) => {
    writeFileSync(join(src, "site.yml"), yml);
    const out = tmp();
    await build(src, out, tmp());
    return { json: readFileSync(join(out, "export.json"), "utf8"), csv: readFileSync(join(out, "download", "records.csv"), "utf8") };
  };
  const off = await run("name: T\n");
  assert.ok(!/SECRET/.test(off.json + off.csv), "no internal value in any output");
  assert.ok(off.csv.includes("container") && off.csv.includes("Box 1"), "container is public");
  assert.ok(!/barcode|location/i.test(off.csv), "the internal columns are not in the header");
  const on = await run("name: T\npublish_locations: yes\n");
  assert.ok(on.json.includes("Shelf-SECRET") && on.csv.includes("BC-SECRET"));
});
