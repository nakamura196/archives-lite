import { test } from "node:test";
import assert from "node:assert/strict";
import { parseDisplay } from "../../apps/public/src/lib/display-file.ts";

test("child_list, child_page_size and child_columns", () => {
  const cfg = parseDisplay([
    "child_list: auto   # table where no child has children",
    "child_page_size: 100",
    "child_columns:",
    "  - identifier",
    "  - field: date_expression",
    "    ja: 年代",
    "fields:",
    "  - extent",
  ].join("\n"));
  assert.equal(cfg.child_list, "auto");
  assert.equal(cfg.child_page_size, "100");
  assert.deepEqual(cfg.columns, [{ field: "identifier" }, { field: "date_expression", ja: "年代" }]);
  assert.deepEqual(cfg.fields, [{ field: "extent" }]);
});

test("a scalar key ends the section above it", () => {
  const cfg = parseDisplay("nav:\n  - /about/\nchild_list: table\ncolors:\n  accent: \"#123\"");
  assert.deepEqual(cfg.nav, [{ path: "/about/" }]);
  assert.equal(cfg.child_list, "table");
  assert.deepEqual(cfg.colors, { accent: "#123" });
});

test("unknown keys and misplaced lines are reported with the line", () => {
  assert.throws(() => parseDisplay("child_rows: 3"), /line 1: expected/);
  assert.throws(() => parseDisplay("child_list:\n  - table"), /line 1: expected/);
  assert.throws(() => parseDisplay("  - extent"), /line 1: indented line/);
});

test("links: entries with a url and labels", () => {
  const cfg = parseDisplay("links:\n  - url: https://example.org/a\n    ja: 例\n    en: Example\ncolors:\n  accent: \"#123\"");
  assert.deepEqual(cfg.links, [{ url: "https://example.org/a", ja: "例", en: "Example" }]);
});
