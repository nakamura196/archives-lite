# Search index (apps/public)

Notes on the split client-side search index: `apps/public/src/lib/search-index.ts` (build),
`apps/public/public/search.js` (browser), `apps/public/src/pages/search-index/*` (files).

## 2026-12-10: meta.json down to a few KB; year search without a word

Closes gaps 1 and 2 of parity-audit.md (2026-12-10, rows #6, #36, #43).

### What changed (meta version 3 -> 4)

- **meta.json** keeps only the kanji table, shard and key-file counts, rows and bytes per shard, and the
  sizes of the year files. The `tree` map (id -> [parent, title], 1.2 M characters, 2.4 MB on the 33k-record test set) is gone.
- **labels.json is gone.** Each shard (`d<n>.json`) and year file is now an object
  `{rows, pos?, tree, agents, subjects, repos}`: the rows plus the ancestors of those rows (breadcrumb path,
  collection facet) and the names their facets need. search.js merges these as files arrive. Overhead on the
  shards: about +5 % (the 12 shards of the 辞職 query: 3.16 -> 3.31 MB).
- **Year files.** `y<decade>s.json` holds every record whose years overlap the decade, with each row's
  tree-order position (`pos`). A decade whose file would exceed one shard (256 KB) is cut into
  `y<year>.json` files instead (33k-record test set: 1870s, 1880s, ... 1960s, 1970s ...). meta.decades maps a decade to the
  bytes of its file, or to `{year: bytes}`. A record spanning many years is repeated in each file; the browser
  counts it once (by id).
- **search.js**: with years and no word, it reads the year files of the range. With years and a word, it reads
  whichever is smaller in bytes: the word's shards or the range's year files. Other filters without a word
  still need every shard and stay limited to sites of at most 4 shards (`ALL_SHARDS`).
- Rows now store first year <= last year (swapped when a date range was entered backwards), so the overlap
  test in search.js agrees with timeline.ts, which already swapped.
- **Home histogram (aspace theme)**: each bar now counts the records whose years include that year
  (`countInYear` in lib/timeline.ts) and links to `#q=&from=Y&to=Y`, not to a word search `#q=Y`.
  The span of years shown is unchanged (yearHistogram in lib/viz.ts: first years, tails trimmed).

### Count rule

A record with years a..b (first four digits of date_begin / date_end; one bound counts for both) belongs to
every year from a to b. A year's number on /timeline/, the home histogram bar, and the search
`#q=&from=Y&to=Y` are the same set. A range search keeps records whose a..b overlaps the range, which equals
the decade number on /timeline/ (a record counted once per decade). Undated records are never in a range.

### Measurement

A 33k-record ArchivesSpace test set (33,360 records), `HOSTING=static PUBLIC_THEME=aspace`, 34 shards. Bytes are the uncompressed
files a fresh browser fetches, simulated by running the built `search.js` under Node with a stub DOM and a
`fetch` that reads the built files (a local script, not kept). Before = the same source before this change.

| query | before: files / bytes / result | after: files / bytes / result |
|---|---|---|
| first word search `#q=辞職` | 15 / 5,847,957 / 115 hits | 14 / 3,363,224 / 115 hits |
| `#q=東京帝國大學` (folded variants) | 25 / 7,580,249 / 1,713 | 24 / 5,094,029 / 1,713 |
| year only `#q=&from=1871&to=1871` | 1 / 2,376,330 / refused ("enter a word") | 2 / 226,489 / 772 hits |
| year only `#q=&from=1968&to=1968` | refused | 2 / 202,143 / 726 |
| decade `#q=&from=1960&to=1969` | refused | 11 / 1,320,785 / 1,971 |
| decade `#q=&from=1870&to=1879` | refused | 11 / 2,358,965 / 6,872 |
| browse page 2 `#q=&p=2` | 2 / 2,639,638 | 2 / 275,271 |
| meta.json alone | 2,376,330 | 4,357 |

- Counts agree: all 141 home histogram bars equal the records overlapping that year counted from the shards and
  from the year files (0 mismatches); 1871: bar 772, /timeline/ 772, search 772; 1968: 726 / 726 / 726;
  1960s: /timeline/ 1,971, search 1,971.
- Disk: search-index 15 MB -> 29 MB (year files 16.4 MB, 138 files; total 69 -> 206 files).
  Accepted: disk is free on static hosting, and each query reads only its own files.
- Small sample (`apps/public/data`, 1 shard): meta 2,097 bytes; `#q=写真` 2 hits; `#q=&from=1950&to=1959` 4 hits =
  /timeline/ 1950s 4. `BASE_PATH=/x/`: histogram and timeline links are `/x/search/#q=&from=…`, searches fetch
  under `/x/search-index/` and return results.

Why not year keys in the key files (the first idea in parity-audit.md): on the 33k-record test set one year's records sit in
10-15 of the 34 shards (1871: 10 shards, 2.6 MB), because dated records of one year are spread over many
collections. Year files hold just those rows.

### Not verified

- In a real browser (Chrome/Safari): only the Node simulation with the real search.js was run.
- The repository facet (`rp`) with more than one repository: no such test data at hand.
- A decade search in a crowded decade still reads 1.3-2.4 MB (1960s, 1870s); acceptable for now, not optimised.

2026-12-10: edited for the public release (test-data names and local paths removed).
