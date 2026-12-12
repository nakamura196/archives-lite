// Split search index for the client-side search page (public/search.js).
//
// Files, all under /search-index/:
//   meta.json      a few KB, read before the first query: the kanji table, shard and key-file
//                  counts, rows and bytes per shard (for paging through everything when the query
//                  is empty), and the bytes of each decade file
//   d<n>.json      shard n: a run of records in tree order (a Part, below)
//   y<decade>s.json decade file: every record whose years overlap that decade (a Part with the
//                  tree-order position of each row). A search with years and no word reads these
//                  instead of the shards: on a 33k-record test set one year touches 10-15 of 34 shards.
//   y<year>.json   year file: the same for one year. A decade whose file would be larger than a
//                  shard is cut into year files instead (33k-record test set: the 1870s would be 2.2 MB, 1871 is 0.2 MB).
//   k<n>.json      key file n: for each 1- or 2-character key, the shards whose text contains it
//
// A Part carries, besides its rows, what the search page needs to show them: the ancestors of its
// rows (for the breadcrumb path and the collection facet) and the names of the agents, subjects and
// repositories they refer to (facet labels). Before version 4 these were one tree in meta.json
// (2.4 MB on the 33k-record test set) and one labels.json (270 KB), fetched before any result could be shown.
//
// Year rule (same as src/lib/timeline.ts): a record with years a..b is found by every range that
// overlaps a..b, so it counts in each year it spans.
//
// The browser looks up the keys of the query words (every character for a one-character word,
// every pair of adjacent characters otherwise), keeps the shards that contain all of them, and
// downloads only those. A shard that holds the word always holds all of its keys, so no hit is
// lost; the final match is the same substring test as before, so the results do not change.
// With one shard there are no key files.
import { LEVEL_LABELS, label, makeFolder, indexEntries, KANJI_FOLD_TABLE } from "@archives-lite/core";
import { readExportMeta } from "../../export-meta.mjs";
import { treeOrder, hasOwnPage, childPageOf, agentsOf, subjectsOf, agents, subjects, roots, repositories, repositoryById } from "./data.ts";
import { lang } from "./site.ts";

/** Target size of one shard (raw JSON). About 40 shards for 40,000 records. */
const SHARD_BYTES = 256 * 1024;
/** Target size of one key file (raw JSON). */
const KEY_FILE_BYTES = 64 * 1024;

/** Must match norm() in public/search.js. */
// The built-in old/new kanji table plus the site's own pairs (site.yml search_variants, CSV builds); a site pair
// for a character already in the table replaces it. The browser gets the same table in meta.json (fold).
const FOLD_TABLE = KANJI_FOLD_TABLE + (readExportMeta().site?.searchVariants ?? "");
const foldKanji = makeFolder(FOLD_TABLE);
export const norm = (s: string) => foldKanji(s.normalize("NFKC").toLowerCase());

/** FNV-1a over UTF-16 code units. Must match keyFile() in public/search.js. */
export function hash(key: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

/** Bitmap of shard numbers as base-32 text: character i holds shards 5i..5i+4. */
function encodeBits(bits: Set<number>, shards: number): string {
  const out: number[] = new Array(Math.ceil(shards / 5)).fill(0);
  for (const b of bits) out[Math.floor(b / 5)] |= 1 << (b % 5);
  return out.map((n) => n.toString(32)).join("");
}

/** Year (first four digits) of a normalised date bound; 0 when there is none. */
const yearOf = (d: string | null) => (d && /^\d{4}/.test(d) ? Number(d.slice(0, 4)) : 0);

/** A file of rows with what the browser needs to show them. See the top of this file. */
interface Part {
  rows: Row[];
  /** Tree-order position of each row (decade files only; a shard's rows follow on from meta.counts). */
  pos?: number[];
  /** Ancestors of the rows: id -> [parent id, title]. */
  tree: Record<number, [number | null, string]>;
  agents: Record<number, string>;
  subjects: Record<number, string>;
  /** Collection (root) id -> repository name; only when there is more than one repository. */
  repos: Record<number, string>;
}

// Row: [id, parent id, title, level label, date, notes, where the record is shown,
//       identifier, first year, last year, agent ids, subject ids].
// The names and subjects are not in the row's text: the browser reads them from the Part by id, so that
// a search can be limited to them (public/search-query.js).
// Where shown: 1 = its own page; 0 = the first page of its parent's page; -n = page n of it.
// Years are 0 when unknown; a record with only one bound has it in both; first <= last.
type Row = [number, number | null, string, string, string, string, number, string, number, number, number[], number[]];

function build() {
  const rows: Row[] = treeOrder().map((r) => [
    r.id,
    r.parent_id,
    r.title,
    label(LEVEL_LABELS, r.level, lang),
    r.date_expression ?? "",
    [
      r.creator_note, r.scope_content, r.notes, r.extent, r.container, r.bibliography,
      indexEntries(r.index).map((e) => [e.term, ...e.refs].join(" ")).join("\n"),
    ].filter(Boolean).join("\n"),
    hasOwnPage(r) ? 1 : childPageOf(r) > 1 ? -childPageOf(r) : 0,
    r.identifier ?? "",
    Math.min(yearOf(r.date_begin ?? r.date_end), yearOf(r.date_end ?? r.date_begin)),
    Math.max(yearOf(r.date_begin ?? r.date_end), yearOf(r.date_end ?? r.date_begin)),
    [...new Set(agentsOf(r.id).map((x) => x.agent.id))],
    [...new Set(subjectsOf(r.id).map((x) => x.id))],
  ]);

  // Cut the rows into shards of about SHARD_BYTES each, keeping tree order so that a collection
  // tends to sit in one or a few shards.
  const shards: Row[][] = [[]];
  let size = 0;
  for (const row of rows) {
    const n = Buffer.byteLength(JSON.stringify(row));
    if (size + n > SHARD_BYTES && shards[shards.length - 1].length) {
      shards.push([]);
      size = 0;
    }
    shards[shards.length - 1].push(row);
    size += n;
  }

  const agentName = new Map(agents.map((a) => [a.id, a.name]));
  const subjectTerm = new Map(subjects.map((x) => [x.id, x.term]));

  // key -> shards that contain it. Keys never include white space: query words cannot.
  const keyShards = new Map<string, Set<number>>();
  if (shards.length > 1) {
    shards.forEach((shard, s) => {
      for (const row of shard) {
        // Same text the browser matches against: title, date, notes, identifier, names and subjects, not the path.
        const linked = [...row[10].map((a) => agentName.get(a) ?? ""), ...row[11].map((x) => subjectTerm.get(x) ?? "")];
        const chars = Array.from(norm([row[2], row[4], row[5], row[7], ...linked].join("\n")));
        for (let i = 0; i < chars.length; i++) {
          if (/\s/.test(chars[i])) continue;
          const keys = [chars[i]];
          if (i + 1 < chars.length && !/\s/.test(chars[i + 1])) keys.push(chars[i] + chars[i + 1]);
          for (const k of keys) {
            let set = keyShards.get(k);
            if (!set) keyShards.set(k, (set = new Set()));
            set.add(s);
          }
        }
      }
    });
  }

  // Spread the keys over key files by hash. The count is a power of two sized from the total.
  const bitsLen = Math.ceil(shards.length / 5);
  let total = 0;
  for (const k of keyShards.keys()) total += k.length * 3 + bitsLen + 6;
  let keyFileCount = 0;
  if (keyShards.size) {
    keyFileCount = 1;
    while (total / keyFileCount > KEY_FILE_BYTES) keyFileCount *= 2;
  }
  const keyFiles: Record<string, string>[] = Array.from({ length: keyFileCount }, () => ({}));
  for (const [k, set] of keyShards) keyFiles[hash(k) % keyFileCount][k] = encodeBits(set, shards.length);

  // Ancestors and names for each part.
  const parentOf = new Map<number, number | null>(rows.map((r) => [r[0], r[1]]));
  const titleOf = new Map<number, string>(rows.map((r) => [r[0], r[2]]));
  const repoOfRoot = new Map<number, string>();
  if (repositories.length > 1) {
    for (const r of roots) {
      const repo = r.repository_id != null ? repositoryById.get(r.repository_id) : undefined;
      if (repo) repoOfRoot.set(r.id, repo.name);
    }
  }
  const part = (list: Row[], pos?: number[]): Part => {
    const p: Part = { rows: list, ...(pos ? { pos } : {}), tree: {}, agents: {}, subjects: {}, repos: {} };
    for (const row of list) {
      let id = row[1];
      let root = row[0];
      while (id != null) {
        root = id;
        if (!p.tree[id]) p.tree[id] = [parentOf.get(id) ?? null, titleOf.get(id) ?? ""];
        id = parentOf.get(id) ?? null;
      }
      const repo = repoOfRoot.get(root);
      if (repo) p.repos[root] = repo;
      for (const a of row[10]) p.agents[a] = agentName.get(a) ?? String(a);
      for (const x of row[11]) p.subjects[x] = subjectTerm.get(x) ?? String(x);
    }
    return p;
  };

  // Decade files: rows (in tree order) whose years overlap the decade.
  const decadeRows = new Map<number, { rows: Row[]; pos: number[] }>();
  rows.forEach((row, i) => {
    if (!row[8]) return;
    for (let d = Math.floor(row[8] / 10) * 10; d <= row[9]; d += 10) {
      let e = decadeRows.get(d);
      if (!e) decadeRows.set(d, (e = { rows: [], pos: [] }));
      e.rows.push(row);
      e.pos.push(i);
    }
  });
  const bytes = (x: unknown) => Buffer.byteLength(JSON.stringify(x));
  // meta.decades: decade -> bytes of its file, or year -> bytes of each year file when it is cut.
  const decades: Record<number, number | Record<number, number>> = {};
  const yearFiles: { name: string; body: Part }[] = [];
  for (const d of [...decadeRows.keys()].sort((a, b) => a - b)) {
    const e = decadeRows.get(d)!;
    const whole = part(e.rows, e.pos);
    const size = bytes(whole);
    if (size <= SHARD_BYTES) {
      decades[d] = size;
      yearFiles.push({ name: `y${d}s`, body: whole });
      continue;
    }
    const years: Record<number, number> = {};
    for (let y = d; y < d + 10; y++) {
      const ix = e.rows.flatMap((row, i) => (row[8] <= y && row[9] >= y ? [i] : []));
      if (!ix.length) continue;
      const body = part(ix.map((i) => e.rows[i]), ix.map((i) => e.pos[i]));
      years[y] = bytes(body);
      yearFiles.push({ name: `y${y}`, body });
    }
    decades[d] = years;
  }

  const shardParts = shards.map((list) => part(list));
  const counts = shards.map((s) => s.length);
  const meta = {
    version: 5,
    fold: FOLD_TABLE,
    shards: shards.length,
    keyFiles: keyFileCount,
    records: rows.length,
    counts,
    // Bytes of each shard and year file, so the browser can choose the cheaper way to a range.
    shardBytes: shardParts.map(bytes),
    decades,
  };
  return { meta, shards: shardParts, keyFiles, yearFiles };
}

let cached: ReturnType<typeof build> | null = null;
export const searchIndex = () => (cached ??= build());
