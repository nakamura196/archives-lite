// scripts/import-xml.mjs: files in, a CSV folder out that build-from-csv.mjs builds.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, existsSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { importXmlFiles, parseArgs } from "../import-xml.mjs";
import { buildFromCsv } from "../build-from-csv.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const xml = (n) => join(here, "..", "..", "packages", "core", "test", "fixtures", "xml", n);
const tmp = () => mkdtempSync(join(tmpdir(), "import-xml-"));
const quiet = async (fn) => {
  const { log, warn, error } = console;
  console.log = console.warn = console.error = () => {};
  try {
    return await fn();
  } finally {
    Object.assign(console, { log, warn, error });
  }
};

test("each fixture is imported without converter errors and the folder builds", async () => {
  for (const n of ["ead2002.xml", "ead3.xml", "marc.xml"]) {
    const out = tmp();
    const r = await quiet(() => importXmlFiles([xml(n), "--out", out]));
    assert.equal(r.ok, true, n);
    for (const f of ["records.csv", "site.yml", "import-report.txt"]) assert.ok(existsSync(join(out, f)), `${n}: ${f}`);
    assert.ok(readFileSync(join(out, "records.csv"), "utf8").startsWith("﻿id,"));
    const site = tmp();
    const b = await quiet(() => buildFromCsv([out, "--out", join(site, "data"), "--files-dir", join(site, "files"), "--offline"]));
    assert.equal(b.ok, true, `${n}: build`);
    assert.ok(JSON.parse(readFileSync(join(site, "data", "export.json"), "utf8")).records.length > 0);
  }
});

test("an existing records.csv is not overwritten without --force; stale agents.csv is removed", async () => {
  const out = tmp();
  await quiet(() => importXmlFiles([xml("ead3.xml"), "--out", out]));
  await assert.rejects(() => quiet(() => importXmlFiles([xml("ead3.xml"), "--out", out])), /exists; use --force/);
  const plain = join(out, "plain.xml");
  writeFileSync(plain, '<ead><archdesc level="collection"><did><unitid>X</unitid><unittitle>Only a title</unittitle></did></archdesc></ead>');
  const r = await quiet(() => importXmlFiles([plain, "--out", out, "--force"]));
  assert.equal(r.ok, true);
  assert.equal(existsSync(join(out, "agents.csv")), false);
  assert.match(readFileSync(join(out, "import-report.txt"), "utf8"), /Imported 1 records, 0 agents/);
});

test("bad input is an error with the file name; arguments are checked", async () => {
  const bad = join(tmp(), "bad.xml");
  writeFileSync(bad, "<ead><archdesc>");
  await assert.rejects(() => quiet(() => importXmlFiles([bad, "--out", tmp()])), /bad\.xml: not well-formed XML/);
  assert.throws(() => parseArgs(["a.xml"]), /usage/);
  assert.throws(() => parseArgs(["a.xml", "--out", "x", "--nope"]), /unknown option/);
  assert.throws(() => parseArgs(["a.xml", "--out", "x", "--language", "fr"]), /ja or en/);
});
