#!/usr/bin/env node
// Export what the public site may show, from D1 (and R2) into apps/public.
//
// Usage:
//   node scripts/export-public.mjs --local    # local D1/R2 (wrangler dev state of apps/admin)
//   node scripts/export-public.mjs --remote   # production D1/R2 (reads only)
//   ... --repo <code> --out apps/public/data-<name>
//       only that repository, treated as published whatever its flag (for a site of its own);
//       writes <out>/export.json. Not for repositories with files in R2 (none are copied).
//
// Output:
//   apps/public/data/export.json   records, agents, subjects and links (gitignored)
//   apps/public/public/files/...   published files copied from R2 (gitignored)
//
// A record is public only when its repository is published, and it and every ancestor are
// published (the repository is read from the top-level record). Agents and subjects are
// exported only when linked to a public record; files only when the file itself is published.
// This script only reads D1, so it does not use the free plan's daily "rows written" quota.

import { mkdirSync, writeFileSync, existsSync, statSync, readdirSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { addImageSizes } from "./add-image-sizes.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const adminDir = join(root, "apps", "admin");
const publicDir = join(root, "apps", "public");
const args = process.argv.slice(2);
const opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
const onlyRepo = opt("--repo");
const outDir = opt("--out") ? join(process.cwd(), opt("--out")) : join(publicDir, "data");
const where = args.includes("--remote") ? "--remote" : args.includes("--local") ? "--local" : null;
if (!where) {
  console.error("usage: export-public.mjs --local|--remote");
  process.exit(2);
}

function wrangler(cmdArgs, opts = {}) {
  return execFileSync("npx", ["wrangler", ...cmdArgs], {
    cwd: adminDir,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
    maxBuffer: 512 * 1024 * 1024,
    ...opts,
  });
}
function query(sql) {
  const out = JSON.parse(wrangler(["d1", "execute", "archives-lite", where, "--json", "--command", sql]));
  return out[0].results;
}

const records = query(`SELECT id, parent_id, root_id, position, level, identifier, title, date_expression,
  date_begin, date_end, extent, creator_note, scope_content, arrangement, access_conditions,
  reproduction_conditions, custodial_history, notes, published, repository_id, created_at, updated_at FROM records`);
const repositories = onlyRepo
  ? query("SELECT id, code, name, 1 AS published FROM repositories").filter((r) => r.code === onlyRepo)
  : query("SELECT id, code, name, published FROM repositories WHERE published = 1");
if (onlyRepo && repositories.length === 0) throw new Error(`no repository with code ${onlyRepo}`);
const publicRepos = new Set(repositories.map((r) => r.id));

// Public = published, and the parent is public (roots: their repository is published).
const byId = new Map(records.map((r) => [r.id, r]));
const memo = new Map();
function isPublic(r) {
  if (memo.has(r.id)) return memo.get(r.id);
  memo.set(r.id, false); // guards against a cycle in broken data
  let ok = r.published === 1;
  if (ok && r.parent_id == null) ok = publicRepos.has(r.repository_id);
  if (ok && r.parent_id != null) {
    const p = byId.get(r.parent_id);
    ok = !!p && isPublic(p);
  }
  memo.set(r.id, ok);
  return ok;
}
const pub = records.filter(isPublic);
const pubIds = new Set(pub.map((r) => r.id));

const recordAgents = query("SELECT record_id, agent_id, role FROM record_agents").filter((l) => pubIds.has(l.record_id));
const recordSubjects = query("SELECT record_id, subject_id FROM record_subjects").filter((l) => pubIds.has(l.record_id));
const agentIds = new Set(recordAgents.map((l) => l.agent_id));
const subjectIds = new Set(recordSubjects.map((l) => l.subject_id));
const agents = query("SELECT id, kind, name, dates, description, authority_uri FROM agents").filter((a) => agentIds.has(a.id));
const subjects = query("SELECT id, term, scheme, authority_uri FROM subjects").filter((s) => subjectIds.has(s.id));
const digitalObjects = query(
  "SELECT id, record_id, position, title, r2_key, url, mime, size, published FROM digital_objects WHERE published = 1",
).filter((d) => pubIds.has(d.record_id));

if (onlyRepo && digitalObjects.some((d) => d.r2_key)) {
  throw new Error("--repo: this repository has files in R2; copying them for a separate site is not supported yet");
}

// Copy published files out of R2. Files already copied with the same size are skipped.
let copied = 0;
let kept = 0;
for (const d of digitalObjects) {
  if (!d.r2_key) continue;
  const dest = join(publicDir, "public", "files", d.r2_key);
  if (existsSync(dest) && statSync(dest).size === d.size) {
    kept++;
    continue;
  }
  mkdirSync(dirname(dest), { recursive: true });
  wrangler(["r2", "object", "get", `archives-lite-files/${d.r2_key}`, where, "--file", dest], { stdio: ["ignore", "ignore", "inherit"] });
  copied++;
}

// Remove files that are no longer public (unpublished or deleted), so they are not deployed again.
const filesDir = join(publicDir, "public", "files");
const wanted = new Set(digitalObjects.filter((d) => d.r2_key).map((d) => join(filesDir, d.r2_key)));
let removed = 0;
if (!onlyRepo && existsSync(filesDir)) {
  for (const e of readdirSync(filesDir, { recursive: true, withFileTypes: true })) {
    const full = join(e.parentPath, e.name);
    if (e.isFile() && !wanted.has(full)) {
      rmSync(full);
      removed++;
    }
  }
}

const data = {
  format: "archives-lite-public-export",
  version: 2,
  exportedAt: new Date().toISOString(),
  source: where === "--remote" ? "remote" : "local",
  repositories: repositories.filter((rp) => pub.some((r) => r.parent_id == null && r.repository_id === rp.id)),
  records: pub,
  agents,
  subjects,
  recordAgents,
  recordSubjects,
  digitalObjects,
};
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "export.json"), JSON.stringify(data));
// Pixel sizes of JPEG/PNG files, for the IIIF manifests; never fails the export.
await addImageSizes(join(outDir, "export.json")).catch((e) => console.warn(`warning: image sizes skipped: ${e.message}`));
console.log(
  `exported ${pub.length} of ${records.length} records (${data.repositories.length} repositories), ${agents.length} agents, ${subjects.length} subjects, ` +
    `${digitalObjects.length} files (${copied} copied, ${kept} unchanged, ${removed} removed)`,
);
