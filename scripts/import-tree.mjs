#!/usr/bin/env node
// Import hierarchical descriptions into D1.
//
// Usage:
//   node scripts/import-tree.mjs <file.json> --local            # local D1 (wrangler dev state)
//   node scripts/import-tree.mjs <file.json> --remote [--force] # production D1
// Options:
//   --published   mark every imported record as published
//   --repo CODE   put the collections in this repository (default: the first one, id order)
//   --dry-run     write the SQL and print the estimate only
//
// Accepted formats:
//   - archives-lite-tree: { collections: [node, ...] }
//   - kurax-archival-hierarchy (archivebase export): { exportedSubtrees: [{ tree: node }, ...] }
// Node fields: level, title, identifier | dcterms:identifier, date | dcterms:date,
//   creator | dcterms:creator, extent, scope_content, notes, children.
//
// D1's free plan allows 100,000 rows written per day for the whole account. Each record costs
// about 1 (table) + 2 (indexes) + FTS rows; the estimate is printed before anything is written.

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const adminDir = join(here, "..", "apps", "admin");
const args = process.argv.slice(2);
const file = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--repo");
const repoCode = args.includes("--repo") ? args[args.indexOf("--repo") + 1] : null;
const where = args.includes("--remote") ? "--remote" : args.includes("--local") ? "--local" : null;
if (!file || !where) {
  console.error("usage: import-tree.mjs <file.json> --local|--remote [--published] [--repo CODE] [--dry-run] [--force]");
  process.exit(2);
}
const published = args.includes("--published") ? 1 : 0;

const LEVELS = new Set(["fonds", "collection", "subfonds", "series", "subseries", "file", "item"]);

// Same rules as packages/core/src/dates.ts (kept dependency-free so this runs on plain Node).
function part(raw) {
  const s = raw.trim();
  const m = /^(\d{4})(?:-?(\d{2})(?:-?(\d{2}))?)?$/.exec(s);
  if (!m) return null;
  const [, y, mo, d] = m;
  if (y === "9999") return null;
  if (!mo || mo === "99" || mo === "00" || +mo > 12) return y;
  if (!d || d === "99" || d === "00" || +d > 31) return `${y}-${mo}`;
  return `${y}-${mo}-${d}`;
}
function range(raw) {
  if (!raw) return [null, null];
  const p = String(raw).split("/");
  if (p.length === 2) return [part(p[0]), part(p[1])];
  const one = part(String(raw));
  return [one, one];
}
function expression(raw, b, e) {
  if (!raw) return null;
  if (!b && !e) return /^9+[-9]*$/.test(String(raw)) ? null : String(raw);
  return b === e ? b : `${b ?? "?"}/${e ?? "?"}`;
}

const sqlStr = (v) => (v == null || v === "" ? "NULL" : `'${String(v).replace(/'/g, "''")}'`);

function wrangler(cmdArgs) {
  return execFileSync("npx", ["wrangler", ...cmdArgs], { cwd: adminDir, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });
}

const data = JSON.parse(readFileSync(file, "utf8"));
const roots = data.collections ?? (data.exportedSubtrees ?? []).map((s) => s.tree);
if (!roots.length) throw new Error("no collections found");

const out = JSON.parse(wrangler(["d1", "execute", "archives-lite", where, "--json", "--command", "SELECT COALESCE(MAX(id),0) AS m, COALESCE((SELECT MAX(position) FROM records WHERE parent_id IS NULL),0) AS p FROM records"]));
let nextId = out[0].results[0].m + 1;
let rootPos = out[0].results[0].p;
const repoSql = repoCode
  ? `SELECT id FROM repositories WHERE code = ${sqlStr(repoCode)}`
  : "SELECT id FROM repositories ORDER BY id LIMIT 1";
const repo = JSON.parse(wrangler(["d1", "execute", "archives-lite", where, "--json", "--command", repoSql]))[0].results[0];
if (!repo) throw new Error(repoCode ? `no repository with code ${repoCode}` : "no repository: create one in the admin app first");

const rows = [];
function walk(node, parentId, rootId, position) {
  const id = nextId++;
  const level = LEVELS.has(node.level) ? node.level : parentId ? "item" : "fonds";
  const rawDate = node.date ?? node["dcterms:date"];
  const [b, e] = range(rawDate);
  // archivebase exports carry a readable slug (example-5851) and an opaque hash identifier:
  // the slug becomes the reference code and the hash is kept in the note.
  const identifier = node.identifier ?? node.slug ?? node["dcterms:identifier"];
  const sourceId = node.slug && node["dcterms:identifier"] ? `Source identifier: ${node["dcterms:identifier"]}` : null;
  const notes = [node.notes, sourceId].filter(Boolean).join("\n\n") || null;
  rows.push(
    `(${id}, ${parentId ?? "NULL"}, ${rootId ?? id}, ${parentId ? "NULL" : repo.id}, ${position}, ${sqlStr(level)}, ${sqlStr(identifier)}, ` +
      `${sqlStr(node.title || "(untitled)")}, ${sqlStr(expression(rawDate, b, e))}, ${sqlStr(b)}, ${sqlStr(e)}, ${sqlStr(node.extent)}, ` +
      `${sqlStr(node.creator ?? node["dcterms:creator"])}, ${sqlStr(node.scope_content)}, ${sqlStr(notes)}, ${published})`,
  );
  (node.children ?? []).forEach((c, i) => walk(c, id, rootId ?? id, i + 1));
}
for (const r of roots) walk(r, null, null, ++rootPos);

const cols = "id, parent_id, root_id, repository_id, position, level, identifier, title, date_expression, date_begin, date_end, extent, creator_note, scope_content, notes, published";
const chunks = [];
for (let i = 0; i < rows.length; i += 200) chunks.push(`INSERT INTO records (${cols}) VALUES\n${rows.slice(i, i + 200).join(",\n")};`);
const sql = chunks.join("\n");

const estimate = rows.length * 6; // table + 2 indexes + FTS (content + doc-size + index segments), rough upper bound
console.error(`${rows.length} records; estimated rows written ≈ ${estimate} (daily free limit: 100,000 for the whole account)`);
if (where === "--remote" && estimate > 50000 && !args.includes("--force")) {
  console.error("Refusing: more than half of the daily quota. Split the input or pass --force.");
  process.exit(1);
}
mkdirSync(join(here, "..", "scratch"), { recursive: true });
const sqlPath = join(here, "..", "scratch", "import.local.sql");
writeFileSync(sqlPath, sql);
if (args.includes("--dry-run")) {
  console.error(`SQL written to ${sqlPath}`);
  process.exit(0);
}
wrangler(["d1", "execute", "archives-lite", where, "--yes", "--file", sqlPath]);
console.error("done");
