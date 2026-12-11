// Copy files that are linked by URL (the ArchivesSpace import keeps them as external links) into
// this system's R2 bucket, so the public site serves them itself and their size can be measured
// for IIIF manifests. The original URL stays in the row as a record of where the file came from;
// the public site prefers r2_key when both are set.
//
//   node scripts/attach-local-files.mjs --local|--remote --dir <folder> --prefix <url prefix> [--dry-run]
//
// A digital object is taken when its url starts with --prefix (required),
// it has no r2_key yet, and <folder>/<file name from the url> exists. Rows that already have an
// r2_key are skipped, so running it twice changes nothing. Keys follow the admin upload's form:
// records/<record id>/<uuid>-<file name>.
import { existsSync, statSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { basename, dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const adminDir = join(here, "..", "apps", "admin");
const args = process.argv.slice(2);
const opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
const where = args.includes("--remote") ? "--remote" : args.includes("--local") ? "--local" : null;
const dir = opt("--dir");
const prefix = opt("--prefix");
const dryRun = args.includes("--dry-run");
if (!where || !dir || !prefix) {
  console.error("usage: attach-local-files.mjs --local|--remote --dir <folder> --prefix <url prefix> [--dry-run]");
  process.exit(2);
}

const MIME = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".tif": "image/tiff", ".tiff": "image/tiff", ".pdf": "application/pdf" };

function wrangler(cmdArgs) {
  return execFileSync("npx", ["wrangler", ...cmdArgs], {
    cwd: adminDir, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"], maxBuffer: 64 * 1024 * 1024,
  });
}
const sqlText = (s) => "'" + String(s).replace(/'/g, "''") + "'";

const rows = JSON.parse(wrangler(["d1", "execute", "archives-lite", where, "--json", "--command",
  `SELECT id, record_id, url FROM digital_objects WHERE r2_key IS NULL AND url LIKE ${sqlText(prefix + "%")} ORDER BY id`]))[0].results;

let done = 0, missing = 0;
for (const row of rows) {
  const name = decodeURIComponent(row.url.slice(prefix.length).split(/[?#]/)[0]);
  const file = resolve(dir, name);
  // Only plain file names under --dir: a url with ../ must not reach other folders.
  if (name.includes("/") || !existsSync(file)) {
    console.warn(`skip ${row.id}: ${name} not in ${dir}`);
    missing++;
    continue;
  }
  const safe = basename(name).replace(/[^\p{L}\p{N}._-]+/gu, "_").slice(-120);
  const key = `records/${row.record_id}/${randomUUID()}-${safe}`;
  const mime = MIME[extname(name).toLowerCase()] ?? "application/octet-stream";
  const size = statSync(file).size;
  console.log(`${dryRun ? "would put" : "put"} ${row.id}: ${name} -> ${key} (${mime}, ${size} bytes)`);
  if (dryRun) continue;
  wrangler(["r2", "object", "put", `archives-lite-files/${key}`, where, "--file", file, "--content-type", mime]);
  // r2_key IS NULL in the condition: a second run started in parallel cannot overwrite the first.
  wrangler(["d1", "execute", "archives-lite", where, "--command",
    `UPDATE digital_objects SET r2_key = ${sqlText(key)}, mime = ${sqlText(mime)}, size = ${size} WHERE id = ${row.id} AND r2_key IS NULL`]);
  done++;
}
console.log(`${done} attached, ${missing} not found, ${rows.length} candidates`);
