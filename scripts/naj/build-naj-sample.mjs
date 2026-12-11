#!/usr/bin/env node
// Build the NAJ sample CSVs (公文録 明治元〜3年, 公文別録, 上書建白書, 巡幸録) from the NAJ SPARQL endpoint.
// Usage: node scripts/naj/build-naj-sample.mjs
// Raw SPARQL responses are cached in samples/naj/cache/ (git-ignored); reruns are offline.
// Uses curl because Node fetch / Python urllib got HTTP 400 from the endpoint.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = join(ROOT, 'samples', 'naj');
const CACHE = join(OUT, 'cache');
mkdirSync(CACHE, { recursive: true });

const ENDPOINT = 'https://www.digital.archives.go.jp/sparql';
const UA = 'archives-lite sample builder';
const BASE = 'http://www.digital.archives.go.jp/';
const PAGE = 2000;
const TOP = '2999753'; // 第一類 公文録
const YEARS = ['568363', '568355', '568358']; // 明治元, 2, 3
// Further fonds of the same group (太政官・内閣関係), each fonds -> file -> item, so the demo lists several collections.
const EXTRA = ['2999816', '2999881', '1068803']; // 第一類 公文別録, 第四類 上書建白書, 第二類 巡幸録
const ROOTS = [TOP, ...EXTRA];
const PREDS = {
  title: 'http://purl.org/dc/terms/title',
  ident: 'http://purl.org/dc/terms/identifier',
  parent: 'http://purl.org/dc/terms/isPartOf',
  start: 'http://www.w3.org/ns/prov#startedAtTime',
  end: 'http://www.w3.org/ns/prov#endedAtTime',
  see: 'http://www.w3.org/2000/01/rdf-schema#seeAlso',
  name: 'http://xmlns.com/foaf/0.1/name',
  acc: 'http://www.digital.archives.go.jp/voc/ead/accessrestrict',
  thumb: 'http://xmlns.com/foaf/0.1/thumbnail',
};
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

function sparql(key, query) {
  const f = join(CACHE, key + '.json');
  if (existsSync(f)) return JSON.parse(readFileSync(f, 'utf8'));
  sleep(1000);
  const out = execFileSync('curl', ['-s', '--fail', '--max-time', '120', '-A', UA, '-H', 'Accept: application/sparql-results+json',
    '--data-urlencode', 'query=' + query, ENDPOINT], { encoding: 'utf8', maxBuffer: 1 << 28 });
  const j = JSON.parse(out);
  writeFileSync(f, JSON.stringify(j));
  return j;
}

// Collect rows [{s, o, lang}] for one pattern, paged.
function collect(tag, pattern, pred) {
  const rows = [];
  for (let off = 0; ; off += PAGE) {
    const q = `SELECT ?s ?o WHERE { ${pattern} ?s <${PREDS[pred]}> ?o } ORDER BY ?s ?o LIMIT ${PAGE} OFFSET ${off}`;
    const b = sparql(`${tag}-${pred}-${off}`, q).results.bindings;
    for (const r of b) rows.push({ s: r.s.value, o: r.o.value, lang: r.o['xml:lang'] || '' });
    if (b.length < PAGE) break;
  }
  return rows;
}

const recs = new Map(); // uri -> {pred: [values]}
function add(rows, pred) {
  for (const { s, o, lang } of rows) {
    if (!s.startsWith(BASE)) continue;
    if (pred === 'title' && lang && lang !== 'ja') continue;
    const r = recs.get(s) || recs.set(s, {}).get(s);
    (r[pred] ||= []).push(o);
  }
}
const fondsValues = `VALUES ?s { ${[...ROOTS, ...YEARS].map((i) => `<${BASE}fonds/${i}>`).join(' ')} }`;
for (const p of Object.keys(PREDS)) add(collect('fonds', fondsValues, p), p);
for (const y of [...YEARS, ...EXTRA]) {
  for (const p of Object.keys(PREDS)) {
    add(collect(`files-${y}`, `?s <${PREDS.parent}> <${BASE}fonds/${y}> .`, p), p);
    add(collect(`items-${y}`, `?f <${PREDS.parent}> <${BASE}fonds/${y}> . ?s <${PREDS.parent}> ?f .`, p), p);
  }
}

const LEVEL = { fonds: null, file: 'file', item: 'item' };
const idOf = (u) => u.split('/').pop();
const rows = [];
for (const [uri, r] of recs) {
  const kind = uri.slice(BASE.length).split('/')[0];
  const id = idOf(uri);
  const level = kind === 'fonds' ? (ROOTS.includes(id) ? 'fonds' : 'series') : LEVEL[kind];
  const parent = (r.parent?.[0] || '').startsWith(BASE) ? idOf(r.parent[0]) : '';
  let start = r.start?.[0] || '';
  let end = r.end?.[0] || '';
  // NAJ data has a few reversed ranges (2370468: 1868-10/1868-08, title says 一月～八月). Keep the text as
  // published in `date`, but give no machine dates rather than guess which end is wrong.
  const reversed = start && end && end < start.slice(0, end.length);
  const dateText = start && end && start !== end ? `${start}/${end}` : start || end;
  if (reversed) { console.warn(`reversed date range kept as text only: ${id} ${dateText}`); start = ''; end = ''; }
  const see = (r.see || []).find((u) => /\/api\/iiif\/\d+\/manifest\.json$/.test(u)) || '';
  const acc = (r.acc?.[0] || '').replace(/^\d+:/, '');
  rows.push({
    id, parent_id: ROOTS.includes(id) ? '' : parent, level, identifier: r.ident?.[0] || '', title: r.title?.[0] || '',
    date: dateText,
    date_begin: start, date_end: end, extent: '', scope_content: '', access_conditions: acc,
    notes: `国立公文書館所蔵／目録データ（CC0）を並べ替えて作成。${uri.replace('http:', 'https:')}`,
    creator: (r.name || []).join(';'), subjects: '', image: (r.thumb?.[0] || ''),
    iiif_info: '', iiif_manifest: see, published: 'true',
  });
}
// Tree order: parent before child, siblings by reference code (then NAJ id), never by title.
const byParent = new Map();
for (const r of rows) (byParent.get(r.parent_id) || byParent.set(r.parent_id, []).get(r.parent_id)).push(r);
const yearOrder = Object.fromEntries(YEARS.map((y, i) => [y, i]));
const rootOrder = Object.fromEntries(ROOTS.map((r, i) => [r, i]));
const cmp = (a, b) => (a.level === 'fonds' ? rootOrder[a.id] - rootOrder[b.id] : a.level === 'series' ? yearOrder[a.id] - yearOrder[b.id]
  : a.identifier < b.identifier ? -1 : a.identifier > b.identifier ? 1 : Number(a.id) - Number(b.id));
const ordered = [];
(function walk(pid) {
  for (const r of (byParent.get(pid) || []).sort(cmp)) { ordered.push(r); walk(r.id); }
})('');

const COLS = ['id', 'parent_id', 'level', 'identifier', 'title', 'date', 'date_begin', 'date_end', 'extent', 'scope_content',
  'access_conditions', 'notes', 'creator', 'subjects', 'image', 'iiif_info', 'iiif_manifest', 'published'];
const esc = (v) => (/[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
const toCsv = (rs) => [COLS.join(','), ...rs.map((r) => COLS.map((c) => esc(String(r[c] ?? ''))).join(','))].join('\n') + '\n';

writeFileSync(join(OUT, 'records.csv'), toCsv(ordered));

// Quick-start: 33 smallest 明治2年 files (by item count) with their items + ancestors.
const Y2 = '568355';
const kids = (id) => byParent.get(id) || [];
const files2 = kids(Y2).map((f) => ({ f, n: kids(f.id).length })).sort((a, b) => a.n - b.n || Number(a.f.id) - Number(b.f.id)).slice(0, 33).map((x) => x.f.id);
const keep = new Set([TOP, Y2, ...files2]);
for (const f of files2) for (const k of kids(f)) keep.add(k.id);
const quick = ordered.filter((r) => keep.has(r.id));
mkdirSync(join(OUT, 'quickstart'), { recursive: true });
writeFileSync(join(OUT, 'quickstart', 'records.csv'), toCsv(quick));

// iiif_info examples: 3 items of the first quick-start file, info.json URL instead of manifest.
const info = JSON.parse(process.env.NAJ_INFO_JSON || 'null');
if (info) {
  mkdirSync(join(OUT, 'examples'), { recursive: true });
  const ex = info.map(({ id, url }) => ({ ...ordered.find((r) => r.id === id), iiif_manifest: '', iiif_info: url }));
  writeFileSync(join(OUT, 'examples', 'info-json.csv'), toCsv(ex));
}
const cnt = (rs) => rs.reduce((m, r) => ((m[r.level] = (m[r.level] || 0) + 1), m), {});
console.log('records.csv', ordered.length, cnt(ordered));
console.log('quickstart', quick.length, cnt(quick));
