# Old/new kanji folding in search

## 2026-12-10

Searching 国 now finds 國 and vice versa on the public site (client-side search).

- What: every character is folded old form -> new form after NFKC + lowercase, both when the
  index keys are built (`apps/public/src/lib/search-index.ts` `norm`) and in the browser
  (`apps/public/public/search.js` `norm`). The stored text is not changed; only match keys are,
  so the key-file hash and the substring test agree on both sides. Highlighting uses the same
  `norm` (1:1 length for BMP kanji), so a variant spelling in the result is highlighted too.
- Single source of truth: `packages/core/src/kanji-variants.ts` (`KANJI_VARIANTS`, `foldKanji`).
  The build writes the table into `/search-index/meta.json` as `fold` (string "oldnew" repeated,
  640 chars = 320 pairs; meta version 2 -> 3). search.js waits for meta.json before the first
  query, so a query typed early is normalised with the table.
- Source: archivebase `kanji-variants` (worktree kanji-variant-fold): 302 pairs of Unihan
  kJapaneseOldVariant (Unicode 18.0.0; the 364 old forms of the Joyo table minus 62 CJK
  compatibility ideographs that NFKC already folds, e.g. U+FA4C -> 社) plus 18 glyph variants
  observed in OCR (敎教 淸清 靑青 ...). 320 pairs total. No chains (no new side is itself an
  old form), no duplicate old forms; 辨/瓣/辯 -> 弁 is many-to-one.
- Excluded on purpose: 邉-type edge variants, 嶋, jinmeiyo variants (冨, 峯), 巖, 窗 (many
  candidates, disputed pairs, false hits). 邊 -> 辺 is in the Joyo list and is kept.
- Tests: `packages/core/test/kanji-variants.test.ts` (table shape, foldKanji, build/browser norm
  equality using the real search.js source, U+FA4C -> 社).
- Verified on `apps/public/dist/search-index` (1 shard, 34 pages built): the sample data holds
  only new forms, so the old spelling was typed as the query. 會 and 会 both return the same 7
  records; 錄/録 5; 寫真/写真 2; 眞/真 2. The browser UI itself was not opened.
- Not verified: a multi-shard site (key files hash the folded 1-2 character keys; same `norm`
  on both sides, but not exercised here).

## 2026-12-11 — per-site pairs (site.yml search_variants)

Trigger: the Daisen City Archives catalogues use forms the built-in table leaves out on purpose. Counted in their records.csv (24,928 catalogue rows, after NFKC): 嶋 195 (島 100), 髙 89, 冨 46, 舘 39, 曾 4, 峯 6, 苅 3, 邉 1, 嶌 1, 淵 1, 遙 1, 舩 1.

- `search_variants: 髙高 嶋島 …` in site.yml (variant, then the search form) goes into export.json as `site.searchVariants` and is appended to the built-in table. The index and meta.json `fold` use the combined table, so the browser folds the same way. A pair for a character already in the table replaces the built-in one (a later Map entry wins).
- Kept per site, not added to the built-in table: these forms are distinct in people's and place names, so whether to merge them is the holder's decision.
- 舘 is left out of the Daisen list: in Akita place names it is a form of its own, not a stand-in for 館. Asked the user.
- Verified on the Daisen build (multi-shard): meta.json fold has 331 pairs (320 + 11); searching 嶋 and 島 both return 245 records. Highlighting of the variant in results was not checked.
