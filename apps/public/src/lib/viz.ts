// Build-time figures for the "modern" parts of the aspace theme: the year histogram on the top page,
// the year span on each collection card, and prev/next siblings on record pages. All plain data:
// the pages draw them as SVG/HTML, with no script.
import type { ArchivalRecord } from "@archives-lite/core";
import { records, children, subtree } from "./data.ts";

/** Year (first four digits) of a normalised date bound; 0 when there is none. */
export const yearOf = (d: string | null | undefined) => (d && /^\d{4}/.test(d) ? Number(d.slice(0, 4)) : 0);
const firstYear = (r: ArchivalRecord) => yearOf(r.date_begin ?? r.date_end);
const lastYear = (r: ArchivalRecord) => yearOf(r.date_end ?? r.date_begin);

/** Records counted by their first year. Years before 1500 or after next year are treated as noise. */
export function yearHistogram() {
  const max = new Date().getFullYear() + 1;
  const counts = new Map<number, number>();
  for (const r of records) {
    const y = firstYear(r);
    if (y >= 1500 && y <= max) counts.set(y, (counts.get(y) ?? 0) + 1);
  }
  const years = [...counts.keys()].sort((a, b) => a - b);
  if (years.length === 0) return null;
  // Trim the thin tails: start and end where 0.5% of the dated records are reached.
  const total = [...counts.values()].reduce((a, b) => a + b, 0);
  let acc = 0, from = years[0], to = years[years.length - 1];
  for (const y of years) { acc += counts.get(y)!; if (acc >= total * 0.005) { from = y; break; } }
  acc = 0;
  for (const y of [...years].reverse()) { acc += counts.get(y)!; if (acc >= total * 0.005) { to = y; break; } }
  const bars = [];
  for (let y = from; y <= to; y++) bars.push({ year: y, n: counts.get(y) ?? 0 });
  return { from, to, total, undated: records.length - total, peak: Math.max(...bars.map((b) => b.n)), bars };
}

/** Earliest and latest year anywhere in a collection, or null when nothing in it is dated. */
export function yearSpan(rootId: number): { from: number; to: number } | null {
  let from = Infinity, to = -Infinity;
  for (const r of subtree(rootId)) {
    const a = firstYear(r), b = lastYear(r);
    if (a) from = Math.min(from, a);
    if (b) to = Math.max(to, b);
  }
  return from === Infinity ? null : { from, to: Math.max(from, to) };
}

/** The whole site's span, the axis the collection cards are drawn against. */
let axisCache: { from: number; to: number } | null | undefined;
export function siteAxis() {
  if (axisCache !== undefined) return axisCache;
  const h = yearHistogram();
  axisCache = h ? { from: h.from, to: h.to } : null;
  return axisCache;
}

/** Previous and next record under the same parent. */
export function siblings(r: ArchivalRecord) {
  const list = children.get(r.parent_id ?? null) ?? [];
  const i = list.findIndex((x) => x.id === r.id);
  return { prev: i > 0 ? list[i - 1] : null, next: i >= 0 && i < list.length - 1 ? list[i + 1] : null, index: i + 1, total: list.length };
}
