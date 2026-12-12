// Shelf locations are security-sensitive. A default build (publish_locations not set) must not put any location code,
// shelf label, barcode or capacity into ANY file of the built site: pages, JSON, search index, EAD3/MARCXML/RiC-O,
// downloads. This builds a small site for real (build-site.mjs: CSV -> export.json -> Astro) and scans every output file.
// With publish_locations: yes the shelf label may appear on the container inventory page, but never a capacity,
// and locations.csv / container_sizes.csv are never copied.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname, relative } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { reportLocations } from "../report-locations.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const SECRETS = ["ZQ-SHELF-77", "ZQ-BUILDING-Wing9", "ZQ-BARCODE-31415", "ZQ-CAP-8675309"];

const walk = (d) => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));

function site(yml) {
  const src = mkdtempSync(join(tmpdir(), "loc-src-"));
  writeFileSync(join(src, "records.csv"), [
    "id,level,identifier,title,parent_id,container,container_barcode,location",
    "F,fonds,F,Test fonds,,,,",
    `F-1,file,F-1,Letters,F,Box 1,${SECRETS[2]},${SECRETS[0]}`,
    `F-2,file,F-2,Maps,F,Box 1,${SECRETS[2]},${SECRETS[0]}`,
  ].join("\n"));
  writeFileSync(join(src, "locations.csv"), `code,label,capacity\n${SECRETS[0]},${SECRETS[1]},8675309\n`);
  writeFileSync(join(src, "container_sizes.csv"), "type,width\nBox,100\n");
  writeFileSync(join(src, "site.yml"), yml);
  const out = mkdtempSync(join(tmpdir(), "loc-site-"));
  const r = spawnSync(process.execPath, [join(root, "scripts", "build-site.mjs")], {
    cwd: root, encoding: "utf8", env: { ...process.env, SITE_DIR: src, OUT_DIR: out, IMAGE_SIZES: "cache-only" },
  });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  return { src, out, log: r.stdout + r.stderr };
}
const leaks = (out, needles) => walk(out).flatMap((f) => {
  const text = readFileSync(f).toString("latin1") + readFileSync(f, "utf8");
  return needles.filter((n) => text.includes(n)).map((n) => `${relative(out, f)}: ${n}`);
});

test("default build: no location code, label, barcode or capacity in any output file", () => {
  const { out, log } = site("name: T\nbase: /\n");
  const files = walk(out);
  assert.ok(files.length > 10 && files.some((f) => /search-index/.test(f)), "the site was built");
  assert.ok(files.some((f) => f.includes("containers")), "the container inventory page exists");
  assert.deepEqual(leaks(out, [...SECRETS, "8675309"]), []);
  assert.ok(!files.some((f) => /locations\.csv|container_sizes\.csv/.test(f)), "the shelf files are not copied");
  assert.ok(!log.includes(SECRETS[0]) && !log.includes(SECRETS[1]), "the build log has no location either");
});

test("publish_locations: yes shows the shelf label on the inventory page, never the capacity, never the shelf files", () => {
  const { out } = site("name: T\nbase: /\npublish_locations: yes\n");
  const page = walk(out).find((f) => /containers[\\/]index\.html$/.test(f));
  assert.ok(readFileSync(page, "utf8").includes(SECRETS[1]), "the label is on the inventory page");
  assert.deepEqual(leaks(out, ["8675309"]), []);
  assert.ok(!walk(out).some((f) => /locations\.csv|container_sizes\.csv/.test(f)));
});

test("the report tool writes outside the site, and refuses an output folder inside apps/public", () => {
  const src = mkdtempSync(join(tmpdir(), "loc-rep-"));
  writeFileSync(join(src, "records.csv"), "id,level,title,parent_id,container,location\nR,fonds,r,,,\nA,file,a,R,Box 1,S\nB,file,b,R,Box 1,S\nC,file,c,R,Box 2,\n");
  writeFileSync(join(src, "locations.csv"), "code,label,capacity\nS,Shelf S,150\n");
  writeFileSync(join(src, "container_sizes.csv"), "type,width\nBox,100\n");
  const out = mkdtempSync(join(tmpdir(), "loc-rep-out-"));
  const r = reportLocations([src, "--out", out]);
  assert.equal(r.ok, true);
  assert.deepEqual(r.files.map((f) => f.slice(out.length + 1)).sort(), ["shelf-report-containers.csv", "shelf-report-shelves.csv", "shelf-report.html"]);
  assert.match(readFileSync(join(out, "shelf-report-shelves.csv"), "utf8"), /S,Shelf S,150,1,100,0,50,free/);
  assert.match(readFileSync(join(out, "shelf-report.html"), "utf8"), /noindex/);
  assert.throws(() => reportLocations([src, "--out", join(root, "apps", "public", "dist")]), /inside apps\/public/);
  assert.ok(!existsSync(join(root, "apps", "public", "dist", "shelf-report.html")));
  // Errors in the input stop the report.
  writeFileSync(join(src, "locations.csv"), "code,capacity\nS,lots\n");
  assert.equal(reportLocations([src, "--out", out]).ok, false);
});
