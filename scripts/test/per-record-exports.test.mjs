// Per-record RiC-O exports (ricoMode) and short links (leafPages on/off) on a real Astro build.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");

function makeSite() {
  const src = mkdtempSync(join(tmpdir(), "rico-rec-src-"));
  writeFileSync(join(src, "records.csv"), [
    "id,level,identifier,title,parent_id,creator,subjects",
    "F,fonds,F,Test fonds,,Alice,History",
    "F-1,item,F-1,First letter,F,Alice,",
    "F-2,item,F-2,Second letter,F,,",
  ].join("\n"));
  writeFileSync(join(src, "site.yml"), "name: Test Site\nbase: /\nurl: https://example.org\n");
  writeFileSync(join(src, "display.yml"), "child_list: table\n");
  return src;
}

function buildSite(src, env = {}) {
  const out = mkdtempSync(join(tmpdir(), "rico-rec-out-"));
  const r = spawnSync(process.execPath, [join(root, "scripts", "build-site.mjs")], {
    cwd: root,
    encoding: "utf8",
    env: { ...process.env, ASTRO_TELEMETRY_DISABLED: process.env.ASTRO_TELEMETRY_DISABLED ?? "1", SITE_DIR: src, OUT_DIR: out, IMAGE_SIZES: "cache-only", ...env },
  });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  return { out, log: r.stdout + r.stderr };
}

function evalData(exportFile, env = {}) {
  const code = `
    import { leafPages, eacMode, ricoMode, records, shortLinkHref } from "./src/lib/data.ts";
    const leaf = records.find((r) => r.parent_id != null);
    console.log(JSON.stringify({ leafPages, eacMode, ricoMode, leafId: leaf.id, shortLink: shortLinkHref(leaf) }));
  `;
  const r = spawnSync(process.execPath, ["--input-type=module", "-e", code], {
    cwd: join(root, "apps", "public"),
    encoding: "utf8",
    env: { ...process.env, EXPORT_FILE: exportFile, ...env },
  });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const line = r.stdout.trim().split("\n").at(-1);
  return JSON.parse(line);
}

test("HOSTING=static writes per-record and per-agent RiC-O files alongside collection files", () => {
  const src = makeSite();
  const { out } = buildSite(src, { HOSTING: "static" });
  // Collection file stays.
  assert.ok(existsSync(join(out, "rico", "1.ttl")));
  // Per-record and per-agent files exist with the same @base and expected triples.
  const rec1 = join(out, "rico", "recordResource", "1.ttl");
  const rec2 = join(out, "rico", "recordResource", "2.ttl");
  const agent1 = join(out, "rico", "agent", "1.ttl");
  assert.ok(existsSync(rec1) && existsSync(rec2) && existsSync(join(out, "rico", "recordResource", "3.ttl")));
  assert.ok(existsSync(agent1));
  const ttl2 = readFileSync(rec2, "utf8");
  assert.match(ttl2, /^@base <https:\/\/example\.org\/rico\/> \.$/m);
  assert.match(ttl2, /<recordResource\/2>\n/);
  assert.match(ttl2, /<recordResource\/1>\n {4}rdfs:label "Test fonds"@ja \./);
  assert.match(readFileSync(agent1, "utf8"), /<agent\/1>\n/);
  // Record page and /data/ page link to the per-record file with data-turtle.
  const recPage = readFileSync(join(out, "records", "2", "index.html"), "utf8");
  assert.match(recPage, /href="\/rico\/recordResource\/2\.ttl"[^>]*data-turtle[^>]*>RiC-O（この記述）<\/a>/);
  const dataPage = readFileSync(join(out, "data", "index.html"), "utf8");
  assert.match(dataPage, /\/rico\/recordResource\/\{id\}\.ttl/);
});

test("HOSTING=cloudflare small fixture fits budget and selects ricoMode=records; RICO=collections turns them off", () => {
  const src = makeSite();
  const cf = buildSite(src, { HOSTING: "cloudflare" });
  assert.ok(existsSync(join(cf.out, "rico", "1.ttl")));
  assert.ok(existsSync(join(cf.out, "rico", "recordResource", "1.ttl")));
  assert.ok(existsSync(join(cf.out, "rico", "agent", "1.ttl")));

  const forced = buildSite(src, { HOSTING: "static", RICO: "collections" });
  assert.ok(existsSync(join(forced.out, "rico", "1.ttl")));
  assert.ok(!existsSync(join(forced.out, "rico", "recordResource")));
  assert.ok(!existsSync(join(forced.out, "rico", "agent")));
  assert.match(forced.log, /RiC-O: written per collection only/);
  const recPage = readFileSync(join(forced.out, "records", "1", "index.html"), "utf8");
  assert.doesNotMatch(recPage, /RiC-O（この記述）/);
});

test("short links point straight to the record when leafPages is on, and stay /r/#<id> when off", () => {
  const src = makeSite();
  const off = buildSite(src, { HOSTING: "static", LEAF_PAGES: "off" });
  const exportFile = join(root, "apps", "public", "data-csv", "export.json");

  const whenOn = evalData(exportFile, { HOSTING: "static", LEAF_PAGES: "on" });
  assert.equal(whenOn.leafPages, true);
  assert.equal(whenOn.shortLink, `/records/${whenOn.leafId}/`);

  const whenOff = evalData(exportFile, { HOSTING: "static", LEAF_PAGES: "off" });
  assert.equal(whenOff.leafPages, false);
  assert.equal(whenOff.shortLink, `/r/#${whenOff.leafId}`);

  // Built HTML with LEAF_PAGES=off keeps /r/#<id> on the copy button and keeps /r/0.json working.
  const parentHtml = readFileSync(join(off.out, "records", "1", "index.html"), "utf8");
  assert.match(parentHtml, /data-copy="https:\/\/example\.org\/r\/#2"/);
  const bucket = JSON.parse(readFileSync(join(off.out, "r", "0.json"), "utf8"));
  assert.equal(bucket["2"], "/records/1/#r2");
});
