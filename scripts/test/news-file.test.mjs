import { test } from "node:test";
import assert from "node:assert/strict";
import { parseNews } from "../../apps/public/src/lib/news-file.ts";

test("items come newest first, with unique addresses (numbered from the bottom) and their text", () => {
  const items = parseNews("# News\n\n## 2026-12-01 Opened\n\n## 2026-12-12 First\n\nText.\n\n### Sub\n\n## 2026-12-12 Second\n");
  assert.deepEqual(items.map((n) => [n.id, n.title, n.body]), [
    ["2026-12-12-2", "First", "Text.\n\n### Sub"],
    ["2026-12-12", "Second", ""],
    ["2026-12-01", "Opened", ""],
  ]);
});

test("no items, and ## inside a code block", () => {
  assert.deepEqual(parseNews("just text\n"), []);
  assert.equal(parseNews("## 2026-01-01 A\n```\n## not a heading\n```")[0].body, "```\n## not a heading\n```");
});

test("a heading without a valid date is reported with its line", () => {
  assert.throws(() => parseNews("\n## Opened"), /line 2: expected/);
  assert.throws(() => parseNews("## 2026-02-30 Opened"), /line 1: expected/);
});
