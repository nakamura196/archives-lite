// Records counted by year, for /timeline/. Same year rule as the search index (search-index.ts):
// the first four digits of date_begin / date_end; a record with one bound has it for both.
// A record spanning several years is counted in EACH of them, so a year's number equals what the
// search page shows for "from = to = that year" (its link target). The total of all years is
// therefore larger than the number of dated records; the page says so. The home page histogram
// (aspace theme, src/pages/index.astro) uses countInYear() and searchRange() for the same reason.
import { records } from "./data.ts";

const yearOf = (d: string | null) => (d && /^\d{4}/.test(d) ? Number(d.slice(0, 4)) : 0);

export interface YearRow { year: number; count: number }
export interface DecadeRow { start: number; count: number; years: YearRow[] }

const byYear = new Map<number, number>();
const byDecade = new Map<number, number>();
let dated = 0;
for (const r of records) {
  let a = yearOf(r.date_begin ?? r.date_end);
  let b = yearOf(r.date_end ?? r.date_begin);
  if (!a || !b) continue;
  if (a > b) [a, b] = [b, a];
  dated++;
  const seenDecades = new Set<number>();
  for (let y = a; y <= b; y++) {
    byYear.set(y, (byYear.get(y) ?? 0) + 1);
    seenDecades.add(Math.floor(y / 10) * 10);
  }
  // A decade counts a record once, however many of its years the record covers.
  for (const d of seenDecades) byDecade.set(d, (byDecade.get(d) ?? 0) + 1);
}

export const datedCount = dated;
export const undatedCount = records.length - dated;

/** Decades in order, each with its years (only years that have records). */
export const decades: DecadeRow[] = [...byDecade.keys()]
  .sort((x, y) => x - y)
  .map((start) => ({
    start,
    count: byDecade.get(start)!,
    years: [...byYear.entries()].filter(([y]) => y >= start && y < start + 10).sort((x, y) => x[0] - y[0]).map(([year, count]) => ({ year, count })),
  }));

export const maxYearCount = Math.max(1, ...byYear.values());

/** Records whose years include y (the same number the search page finds for from = to = y). */
export const countInYear = (y: number) => byYear.get(y) ?? 0;
export const maxDecadeCount = Math.max(1, ...byDecade.values());

/** Search page link for a year range; search.js reads the fragment (#q=&from=&to=).
 *  Without base path: pass it through withBase(). */
export const searchRange = (from: number, to: number) => `/search/#q=&from=${from}&to=${to}`;
