// A built site holds only the files its own export.json names. apps/public/public/files and the data folder are shared
// by all sites built from one checkout, so images of another site may lie there.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { copyExportFiles } from "../../apps/public/export-files.mjs";

const pub = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "apps", "public");
const put = (path, text) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
};
const list = (dir) => existsSync(dir)
  ? readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name).slice(dir.length + 1)).sort()
  : [];

test("only named files are kept, from the first folder that has them; missing and outside names are reported", () => {
  const tmp = mkdtempSync(join(tmpdir(), "export-files-"));
  const out = join(tmp, "out");
  const [beside, shared] = [join(tmp, "data", "files"), join(tmp, "shared")];
  put(join(beside, "images/a.png"), "own");
  put(join(beside, "images/stale.png"), "x");
  put(join(shared, "images/a.png"), "other");
  put(join(shared, "records/2/b c.jpg"), "b");
  put(join(tmp, "data", "download", "records.csv"), "r");
  put(join(tmp, "data", "download", "agents.csv"), "stale");
  put(join(tmp, "secret.txt"), "s");
  put(join(out, "files/records/9/other-site.jpg"), "x"); // copied by Astro from public/files
  put(join(out, "index.html"), "page");
  const r = copyExportFiles({
    out, exportDir: join(tmp, "data"), filesDirs: [beside, shared],
    keys: ["images/a.png", "records/2/b c.jpg", "records/2/b c.jpg", "images/none.png", "../../secret.txt"],
    download: { records: "download/records.csv" },
  });
  assert.deepEqual(list(out), ["download/records.csv", "files/images/a.png", "files/records/2/b c.jpg", "index.html"]);
  assert.equal(readFileSync(join(out, "files/images/a.png"), "utf8"), "own");
  assert.deepEqual(r, { copied: 3, missing: ["images/none.png", "../../secret.txt"] });
});

test("a site without files gets no files or download folder", () => {
  const out = mkdtempSync(join(tmpdir(), "export-files-"));
  put(join(out, "files/other-site.jpg"), "x");
  copyExportFiles({ out, exportDir: out, filesDirs: [join(out, "files")] });
  assert.deepEqual(readdirSync(out), []);
});

// Astro writes to apps/public/.astro/.prerender whenever OUT_DIR is outside apps/public, so two builds must not run at
// the same time (locations-leak.test.mjs builds too). npm test therefore runs the files one by one: --test-concurrency=1.
test("a real build leaves out another site's image lying in public/files and beside export.json", () => {
  const data = mkdtempSync(join(tmpdir(), "export-files-data-"));
  const out = mkdtempSync(join(tmpdir(), "export-files-site-"));
  // A folder name of its own: this checkout's real files are not touched.
  const own = `test-${process.pid}`;
  const shared = join(pub, "public", "files", own);
  const record = { parent_id: null, root_id: 1, position: 1, level: "fonds", identifier: "F", title: "Test fonds", published: 1, repository_id: 1 };
  const file = { record_id: 1, title: null, url: null, mime: "image/png", size: 5, published: 1 };
  writeFileSync(join(data, "export.json"), JSON.stringify({
    format: "archives-lite-public-export", version: 2, exportedAt: "2026-12-11T00:00:00Z", source: "local",
    repositories: [{ id: 1, code: "R", name: "Repo", published: 1 }],
    records: [{ id: 1, ...record }], agents: [], subjects: [], recordAgents: [], recordSubjects: [],
    digitalObjects: [{ id: 1, position: 1, r2_key: `${own}/mine.png`, ...file }, { id: 2, position: 2, r2_key: "images/beside.png", ...file }],
  }));
  put(join(data, "files/images/beside.png"), "beside");
  put(join(data, "files/images/other-site.png"), "x");
  try {
    put(join(shared, "mine.png"), "mine");
    put(join(shared, "other-site.png"), "x");
    const r = spawnSync("npm", ["run", "build"], {
      cwd: pub, encoding: "utf8", env: { ...process.env, EXPORT_FILE: join(data, "export.json"), OUT_DIR: out, HOSTING: "static" },
    });
    assert.equal(r.status, 0, r.stdout + r.stderr);
  } finally {
    rmSync(shared, { recursive: true, force: true });
  }
  assert.ok(existsSync(join(out, "index.html")), "the site was built");
  assert.deepEqual(list(join(out, "files")), ["images/beside.png", `${own}/mine.png`]);
});
