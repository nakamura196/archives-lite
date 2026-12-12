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

## 2026-12-11: advanced search (field, OR, NOT, phrase); meta version 5

- **The query text is the only state.** The rows of the form write the text of `#q=` and are filled from it, so no
  new URL keys were needed and every old link still works. The language is in `public/search-query.js` (an ES module
  without DOM, tested by `scripts/test/search-query.test.mjs`); `search.js` became a module to import it.
- **OR binds its neighbours first** and there are no brackets, so any query can be shown as a flat list of rows.
  Excluded words are moved to the end; an excluded word never joins an OR.
- A row with several words applies its operator and field to each word; quotes keep a phrase.
- **Names and subjects left the row's text.** They were mixed with the notes, so "only in names" was impossible. The
  browser now reads them by id from the maps each file already carries for the facets. The key files still cover
  them. On the 33k-record test set search-index went from 30 MB to 27 MB (Cloudflare build, `du`).
- **Which shards are read:** for each group of alternatives the union, then the intersection of the groups. Fields
  and excluded words do not narrow it. A phrase is looked up by its words, since keys never span white space.
  A query of excluded words only needs every shard, so it has the same limit as filters without a word (`ALL_SHARDS`),
  unless a range of years is given.
- Rejected: separate URL keys per row (two ways to write one query), brackets (cannot be shown as rows), a field for
  dates (the range of years does it).
- Changed behaviour: a leading `-`, a quoted word, a capital `OR` between words, and a known field name before a colon
  are now operators. Quotes make them plain text again.

### Checked (Chrome, 33,360 records, several shards)

- Plain queries give the same counts as the code before: 辞職 115, 東京帝国大学 1,713, 東京 写真 96, 1871 783, a 33,360.
- Eleven queries with operators equal a brute-force count over all shards, for example 名前:東京帝国大学 594,
  写真 OR 地図 東京 111, 東京 -写真 12,345, 題名:写真 -題名:東京 378. The brute force shares parse/match code with the
  page, so it checks the choice of shards; the meaning of the operators is checked by the unit tests.
- The form (three rows, Enter), removing a row, and the layout at 1280 and 375 px.

Not verified: Safari, a real phone, a phrase with hits in real data (the test set has none for the two tried),
a screen reader.
