#!/usr/bin/env node
// Import an ArchivesSpace export (JSON Lines written by scripts/export-aspace.py) into D1.
//
// Usage:
//   node scripts/import-aspace.mjs <dir> --local|--remote [--repo 2 --repo 3] [--lang ja|en] [--update [--columns a,b]] [--dry-run] [--force]
//
// --update: do not add anything. For records already in D1 (found by the ArchivesSpace URI kept in notes),
//   rewrite only the descriptive columns whose value differs from the export (level, extent, title, notes...).
//   Use it after a change to the mapping below; a full re-import would write every row again (D1 row budget).
//   --columns level,extent limits it to those columns, so that edits made in the admin to other fields are kept.
//   Run with --dry-run first: it prints which columns would change and writes the SQL to scratch/.
//
// Mapping (ArchivesSpace -> archives-lite):
//   resource / archival_object -> records (tree rebuilt from parent/resource refs and position)
//   level: collection -> collection, recordgrp -> fonds, subgrp -> subfonds, class -> series, otherlevel -> item
//   id_0..id_3 or component_id -> identifier; all dates -> date_* (overall span) and the date text (each date, "; "); extents -> extent text
//     ("2 冊": the extent type's display name from scripts/lib/aspace-labels.json in --lang, default ja;
//     ArchivesSpace's API gives only the code, e.g. volumes)
//   notes: scopecontent, arrangement, accessrestrict, userestrict, custodhist -> their columns;
//          odd labelled 作成者… -> creator_note; everything else -> notes (with its label)
//   agents (people, corporate_entities, families) -> agents; linked_agents -> record_agents
//   subjects -> subjects; digital_object instances -> digital_objects (url = first file_uri)
//   publish -> published. The ArchivesSpace URI is kept at the end of notes.
//   repository -> repositories, matched by repo_code. A repository that does not exist yet is
//     created UNPUBLISHED, whatever its flag in ArchivesSpace: nothing becomes public until an
//     editor switches the repository on. Existing repositories keep their switch.
// Only agents and subjects linked from the imported records are written.
//
// D1's free plan allows 100,000 rows written per day for the whole account; the estimate
// (table rows + index entries + FTS rows) is printed before anything is written.

import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const adminDir = join(here, "..", "apps", "admin");
const args = process.argv.slice(2);
const dir = args.find((a, i) => !a.startsWith("--") && !["--repo", "--lang", "--columns"].includes(args[i - 1]));
const where = args.includes("--remote") ? "--remote" : args.includes("--local") ? "--local" : null;
if (!dir || !where) {
  console.error("usage: import-aspace.mjs <dir> --local|--remote [--repo N ...] [--dry-run] [--force]");
  process.exit(2);
}
const lang = args.includes("--lang") ? args[args.indexOf("--lang") + 1] : "ja";
const update = args.includes("--update");
const repos = new Set(args.flatMap((a, i) => (args[i - 1] === "--repo" ? [Number(a)] : [])));

const load = (name) =>
  existsSync(join(dir, `${name}.jsonl`))
    ? readFileSync(join(dir, `${name}.jsonl`), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l))
    : [];
const inRepo = (r) => !repos.size || repos.has(r._repo);

const LEVEL = {
  collection: "collection", recordgrp: "fonds", fonds: "fonds", subgrp: "subfonds", subfonds: "subfonds",
  class: "series", series: "series", subseries: "subseries", file: "file", item: "item", otherlevel: "item",
};
const LABELS = JSON.parse(readFileSync(join(here, "lib", "aspace-labels.json"), "utf8"));
const unlabelled = new Set();
function enumLabel(en, code) {
  const l = LABELS[en]?.[lang]?.[code] ?? LABELS[en]?.en?.[code];
  if (!l) unlabelled.add(`${en}:${code}`);
  return l ?? code;
}
const NOTE_COLUMN = {
  scopecontent: "scope_content", arrangement: "arrangement", accessrestrict: "access_conditions",
  userestrict: "reproduction_conditions", custodhist: "custodial_history",
};

function noteText(n) {
  if (n.content) return [].concat(n.content).join("\n");
  return (n.subnotes ?? []).map((s) => [].concat(s.content ?? s.items?.map((i) => i.value ?? i) ?? []).join("\n")).join("\n\n");
}
// Same date rules as import-tree.mjs: keep year / year-month / full date, drop placeholders.
function part(raw) {
  if (!raw) return null;
  const m = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?/.exec(String(raw).trim());
  if (!m || m[1] === "9999") return null;
  return [m[1], m[2], m[3]].filter(Boolean).join("-");
}

const sqlVal = (v) => (typeof v === "number" ? String(v) : v == null ? "NULL" : sqlStr(v));
const sqlStr = (v) => (v == null || v === "" ? "NULL" : `'${String(v).replace(/'/g, "''")}'`);
const wrangler = (a) => execFileSync("npx", ["wrangler", ...a], { cwd: adminDir, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"], maxBuffer: 1 << 28 });

// --- next free ids -------------------------------------------------------------------------
const max = JSON.parse(wrangler(["d1", "execute", "archives-lite", where, "--json", "--command",
  "SELECT (SELECT COALESCE(MAX(id),0) FROM records) r, (SELECT COALESCE(MAX(position),0) FROM records WHERE parent_id IS NULL) p, " +
  "(SELECT COALESCE(MAX(id),0) FROM agents) a, (SELECT COALESCE(MAX(id),0) FROM subjects) s, (SELECT COALESCE(MAX(id),0) FROM digital_objects) d"]))[0].results[0];
let [nextRec, rootPos, nextAgent, nextSubj, nextDo] = [max.r + 1, max.p, max.a + 1, max.s + 1, max.d + 1];

// --- repositories --------------------------------------------------------------------------
const existingRepos = JSON.parse(wrangler(["d1", "execute", "archives-lite", where, "--json", "--command",
  "SELECT id, code FROM repositories"]))[0].results;
const repoIdByCode = new Map(existingRepos.map((r) => [r.code, r.id]));
let nextRepo = Math.max(0, ...existingRepos.map((r) => r.id)) + 1;
const repoRows = [];
const repoId = new Map(); // aspace repo number -> archives-lite repository id
for (const r of load("repositories")) {
  const n = Number(r.uri.split("/").pop());
  if (repos.size && !repos.has(n)) continue;
  const code = String(r.repo_code).replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 40);
  if (!repoIdByCode.has(code)) {
    repoIdByCode.set(code, nextRepo);
    repoRows.push(`(${nextRepo}, ${sqlStr(code)}, ${sqlStr(r.name)}, 0)`);
    console.error(`new repository ${code} (${r.name}) -> id ${nextRepo}, unpublished`);
    nextRepo++;
  }
  repoId.set(n, repoIdByCode.get(code));
}

// --- records -------------------------------------------------------------------------------
const resources = load("resources").filter(inRepo);
const aos = load("archival_objects").filter(inRepo);
const children = new Map(); // parent uri -> [ao]
for (const ao of aos) {
  const p = ao.parent?.ref ?? ao.resource.ref;
  if (!children.has(p)) children.set(p, []);
  children.get(p).push(ao);
}
for (const list of children.values()) list.sort((x, y) => x.position - y.position);

const recId = new Map(); // aspace uri -> archives-lite id
const RECORD_COLS = ["id", "parent_id", "root_id", "repository_id", "position", "level", "identifier", "title", "date_expression",
  "date_begin", "date_end", "extent", "creator_note", "scope_content", "arrangement", "access_conditions", "reproduction_conditions",
  "custodial_history", "notes", "published"];
const recs = [], agentLinks = [], subjLinks = [], doLinks = [];
function addRecord(r, parentId, rootId, position, repository = null) {
  const id = nextRec++;
  recId.set(r.uri, id);
  const ident = r.component_id ?? [r.id_0, r.id_1, r.id_2, r.id_3].filter(Boolean).join("-");
  // Every date of the record: D1 holds one range, so it gets the overall span, and the date text names each date.
  // Creation dates only when the record has any (a "digitized" date is not the date of the material).
  const created = (r.dates ?? []).filter((d) => d.label === "creation");
  const ds = (created.length ? created : r.dates ?? []).map((d) => ({ d, b: part(d.begin), e: part(d.end ?? d.begin) }));
  const starts = ds.map((x) => x.b ?? x.e).filter(Boolean).sort();
  const stops = ds.map((x) => x.e ?? x.b).filter(Boolean).sort();
  const [b, e] = [starts[0] ?? null, stops[stops.length - 1] ?? null];
  const dateText = ds.map(({ d, b: db, e: de }) => d.expression ?? (db && (db === de ? db : `${db}/${de ?? "?"}`))).filter(Boolean).join("; ");
  const cols = { scope_content: [], arrangement: [], access_conditions: [], reproduction_conditions: [], custodial_history: [] };
  const creator = [], other = [];
  for (const n of r.notes ?? []) {
    const t = noteText(n);
    if (!t) continue;
    if (NOTE_COLUMN[n.type]) cols[NOTE_COLUMN[n.type]].push(t);
    else if (n.type === "odd" && /作成者|creator/i.test(n.label ?? "")) creator.push(t);
    else other.push(n.label ? `${n.label}: ${t}` : `[${n.type}] ${t}`);
  }
  other.push(`ArchivesSpace: ${r.uri}`);
  const j = (a) => (a.length ? a.join("\n\n") : null);
  const extent = (r.extents ?? []).map((x) => `${x.number} ${enumLabel("extent_extent_type", x.extent_type)}`).join("; ") || null;
  recs.push({
    uri: r.uri, id, parent_id: parentId, root_id: rootId ?? id, repository_id: repository, position,
    level: LEVEL[r.level] ?? "item", identifier: ident || null, title: r.title || r.display_string || "(untitled)",
    date_expression: dateText || null, date_begin: b, date_end: e,
    extent, creator_note: j(creator), scope_content: j(cols.scope_content), arrangement: j(cols.arrangement),
    access_conditions: j(cols.access_conditions), reproduction_conditions: j(cols.reproduction_conditions),
    custodial_history: j(cols.custodial_history), notes: j(other), published: r.publish ? 1 : 0,
  });
  for (const la of r.linked_agents ?? []) agentLinks.push([id, la.ref, ["creator", "subject", "source"].includes(la.role) ? la.role : "subject"]);
  for (const s of r.subjects ?? []) subjLinks.push([id, s.ref]);
  for (const inst of r.instances ?? []) if (inst.digital_object) doLinks.push([id, inst.digital_object.ref]);
  (children.get(r.uri) ?? []).forEach((c, i) => addRecord(c, id, rootId ?? id, i + 1));
}
for (const res of resources) {
  if (!repoId.has(res._repo)) throw new Error(`repository ${res._repo} is missing from repositories.jsonl`);
  addRecord(res, null, null, ++rootPos, repoId.get(res._repo));
}

// --- agents, subjects, digital objects ------------------------------------------------------
const KIND = { agent_person: "person", agent_corporate_entity: "corporate", agent_family: "family" };
const agentsByUri = new Map([...load("agents_people"), ...load("agents_corporate_entities"), ...load("agents_families")].map((a) => [a.uri, a]));
const agentId = new Map(), agentRows = [];
for (const [, ref] of agentLinks) {
  if (agentId.has(ref) || !agentsByUri.has(ref)) continue;
  const a = agentsByUri.get(ref), id = nextAgent++;
  agentId.set(ref, id);
  const name = a.display_name ?? a.names?.[0] ?? {};
  const desc = (a.notes ?? []).map(noteText).filter(Boolean).join("\n\n") || null;
  agentRows.push(`(${id}, ${sqlStr(KIND[a.jsonmodel_type] ?? "person")}, ${sqlStr(name.sort_name ?? a.title)}, ` +
    `${sqlStr(a.dates_of_existence?.[0]?.expression)}, ${sqlStr(desc)}, ${sqlStr(name.authority_id)})`);
}
const subjByUri = new Map(load("subjects").map((s) => [s.uri, s]));
const subjId = new Map(), subjRows = [];
for (const [, ref] of subjLinks) {
  if (subjId.has(ref) || !subjByUri.has(ref)) continue;
  const s = subjByUri.get(ref), id = nextSubj++;
  subjId.set(ref, id);
  subjRows.push(`(${id}, ${sqlStr(s.title)}, ${sqlStr(s.source)}, ${sqlStr(s.authority_id)})`);
}
const doByUri = new Map(load("digital_objects").map((d) => [d.uri, d]));
const doRows = [];
const doPos = new Map();
for (const [rid, ref] of doLinks) {
  const d = doByUri.get(ref);
  if (!d) continue;
  for (const fv of d.file_versions?.length ? d.file_versions : [{}]) {
    if (!fv.file_uri) continue;
    const pos = (doPos.get(rid) ?? 0) + 1;
    doPos.set(rid, pos);
    doRows.push(`(${nextDo++}, ${rid}, ${pos}, ${sqlStr(d.title)}, NULL, ${sqlStr(fv.file_uri)}, NULL, NULL, ${d.publish && fv.publish !== false ? 1 : 0})`);
  }
}
const raRows = [...new Set(agentLinks.filter(([, ref]) => agentId.has(ref)).map(([r, ref, role]) => `(${r}, ${agentId.get(ref)}, '${role}')`))];
const rsRows = [...new Set(subjLinks.filter(([, ref]) => subjId.has(ref)).map(([r, ref]) => `(${r}, ${subjId.get(ref)})`))];

// --- --update: rewrite only what differs in records already in D1 -----------------------------
if (unlabelled.size) console.error(`no display name for: ${[...unlabelled].join(", ")} (the code is kept; add it to aspace-labels.json)`);
if (update) {
  // Descriptive columns only; the tree (parent, position, root) and the repository are left as they are.
  const ALL = ["level", "identifier", "title", "date_expression", "date_begin", "date_end", "extent", "creator_note",
    "scope_content", "arrangement", "access_conditions", "reproduction_conditions", "custodial_history", "notes", "published"];
  const only = args.includes("--columns") ? args[args.indexOf("--columns") + 1].split(",") : ALL;
  const bad = only.filter((c) => !ALL.includes(c));
  if (bad.length) { console.error(`unknown column: ${bad.join(", ")}`); process.exit(2); }
  const COLS = [...new Set([...only, "notes"])]; // notes is read to find the URI; compared only if asked
  const compare = only;
  const FTS = new Set(["title", "identifier", "creator_note", "scope_content", "notes"]); // records_au trigger
  const existing = JSON.parse(wrangler(["d1", "execute", "archives-lite", where, "--json", "--command",
    `SELECT id, ${COLS.join(", ")} FROM records WHERE notes LIKE '%ArchivesSpace: /repositories/%'`]))[0].results;
  const byUri = new Map();
  for (const row of existing) {
    const m = /ArchivesSpace: (\/repositories\/\S+)$/.exec(row.notes ?? "");
    if (m) byUri.set(m[1], row);
  }
  const norm = (v) => (v === "" || v === undefined ? null : v);
  const statements = [], changed = {};
  let missing = 0, rowsWritten = 0;
  for (const r of recs) {
    const old = byUri.get(r.uri);
    if (!old) { missing++; continue; }
    const diff = compare.filter((c) => norm(old[c]) !== norm(r[c]));
    if (!diff.length) continue;
    for (const c of diff) changed[c] = (changed[c] ?? 0) + 1;
    statements.push(`UPDATE records SET ${diff.map((c) => `${c} = ${sqlVal(r[c])}`).join(", ")} WHERE id = ${old.id};`);
    // 1 row, plus the FTS delete + insert (~3 rows each) when a searched column changes.
    rowsWritten += 1 + (diff.some((c) => FTS.has(c)) ? 6 : 0);
  }
  console.error(`records in export ${recs.length}, found in D1 ${recs.length - missing}, to update ${statements.length}; ` +
    `columns: ${JSON.stringify(changed)}`);
  if (missing) console.error(`${missing} records of the export are not in D1 (not added: --update only rewrites)`);
  console.error(`estimated rows written ≈ ${rowsWritten} (daily free limit: 100,000 for the whole account)`);
  if (where === "--remote" && rowsWritten > 50000 && !args.includes("--force")) {
    console.error("Refusing: more than half of the daily quota. Pass --force.");
    process.exit(1);
  }
  mkdirSync(join(here, "..", "scratch"), { recursive: true });
  const sqlPath = join(here, "..", "scratch", "import-aspace-update.sql");
  writeFileSync(sqlPath, statements.join("\n"));
  if (args.includes("--dry-run") || !statements.length) {
    console.error(statements.length ? `SQL written to ${sqlPath}` : "nothing to update");
    process.exit(0);
  }
  wrangler(["d1", "execute", "archives-lite", where, "--yes", "--file", sqlPath]);
  console.error("done");
  process.exit(0);
}

// --- SQL (statements kept under ~90 KB: D1's remote limit is 100 KB per statement) -----------
const statements = [];
function insert(table, cols, rows) {
  let batch = [], size = 0;
  const flush = () => { if (batch.length) statements.push(`INSERT INTO ${table} (${cols}) VALUES\n${batch.join(",\n")};`); batch = []; size = 0; };
  for (const r of rows) {
    if (size + r.length > 90_000 || batch.length >= 200) flush();
    batch.push(r); size += r.length;
  }
  flush();
}
insert("repositories", "id, code, name, published", repoRows);
const recRows = recs.map((r) => `(${RECORD_COLS.map((c) => sqlVal(r[c])).join(", ")})`);
insert("records", RECORD_COLS.join(", "), recRows);
insert("agents", "id, kind, name, dates, description, authority_uri", agentRows);
insert("subjects", "id, term, scheme, authority_uri", subjRows);
insert("record_agents", "record_id, agent_id, role", raRows);
insert("record_subjects", "record_id, subject_id", rsRows);
insert("digital_objects", "id, record_id, position, title, r2_key, url, mime, size, published", doRows);

// rows written: records = table + 2 indexes + ~3 FTS rows; link tables = table + PK index + 1 index.
const estimate = repoRows.length * 2 + recRows.length * 6 + agentRows.length + subjRows.length + (raRows.length + rsRows.length) * 3 + doRows.length * 2;
console.error(`repositories ${repoRows.length} new, records ${recRows.length}, agents ${agentRows.length}, subjects ${subjRows.length}, ` +
  `agent links ${raRows.length}, subject links ${rsRows.length}, digital objects ${doRows.length}`);
console.error(`estimated rows written ≈ ${estimate} (daily free limit: 100,000 for the whole account)`);
if (where === "--remote" && estimate > 50000 && !args.includes("--force")) {
  console.error("Refusing: more than half of the daily quota. Import fewer repositories or pass --force.");
  process.exit(1);
}
mkdirSync(join(here, "..", "scratch"), { recursive: true });
const sqlPath = join(here, "..", "scratch", "import-aspace.sql");
writeFileSync(sqlPath, statements.join("\n"));
if (args.includes("--dry-run")) {
  console.error(`SQL written to ${sqlPath}`);
  process.exit(0);
}
wrangler(["d1", "execute", "archives-lite", where, "--yes", "--file", sqlPath]);
console.error("done");
