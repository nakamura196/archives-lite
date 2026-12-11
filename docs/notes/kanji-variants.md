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
