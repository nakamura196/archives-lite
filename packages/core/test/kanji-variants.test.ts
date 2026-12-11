// Old/new kanji folding: the table, and that the browser's norm() (public/search.js) agrees
// with the build-time norm() (apps/public/src/lib/search-index.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { foldKanji, KANJI_VARIANTS, KANJI_FOLD_TABLE } from "../src/index.ts";

// Same definition as norm() in apps/public/src/lib/search-index.ts (that file imports Astro-side
// modules, so the test restates it; a check below keeps the source text in step).
const buildNorm = (s: string) => foldKanji(s.normalize("NFKC").toLowerCase());

// Build the browser's norm() from the real search.js source.
const js = readFileSync(new URL("../../../apps/public/public/search.js", import.meta.url), "utf8");
const snippet = js.slice(js.indexOf("var fold = {};"), js.indexOf("function hash("));
const clientNorm = new Function(`${snippet}; return { norm, setFold };`)() as {
  norm: (s: string) => string;
  setFold: (t: string) => void;
};
clientNorm.setFold(KANJI_FOLD_TABLE);

test("table size and shape", () => {
  assert.equal(KANJI_VARIANTS.size, 320);
  for (const [o, n] of KANJI_VARIANTS) {
    assert.equal(Array.from(o).length, 1);
    assert.equal(Array.from(n).length, 1);
    assert.ok(!KANJI_VARIANTS.has(n), `chain: ${o} -> ${n}`);
  }
});

test("foldKanji folds old forms to new forms", () => {
  assert.equal(foldKanji("國學"), "国学");
  assert.equal(foldKanji("国学"), "国学");
  assert.equal(foldKanji("辨辯瓣"), "弁弁弁");
  assert.equal(foldKanji("敎淸靑"), "教清青");
  assert.equal(foldKanji("abc 日本"), "abc 日本");
});

test("index side and query side normalise the same", () => {
  assert.equal(buildNorm("國學"), buildNorm("国学"));
  // CJK compatibility ideograph U+FA4C is folded by NFKC
  assert.equal(buildNorm("社"), "社");
  assert.equal(buildNorm("社會"), buildNorm("社会"));
  for (const s of ["國學院 Ａ", "舊字體", "辨/辯", "社", "Tokyo 東京"]) {
    assert.equal(clientNorm.norm(s), buildNorm(s), s);
  }
  assert.ok(readFileSync(new URL("../../../apps/public/src/lib/search-index.ts", import.meta.url), "utf8")
    .includes('foldKanji(s.normalize("NFKC").toLowerCase())'));
});

test("every table pair agrees on both sides", () => {
  for (const [o, n] of KANJI_VARIANTS) assert.equal(clientNorm.norm(o), n);
});
