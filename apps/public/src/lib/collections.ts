// Collections browse (/collections/), after ArchivesSpace's collection list: paged, with the same
// sort orders (title, year, identifier; ascending and descending). Each order is its own set of
// static pages: /collections/ and /collections/page/<n>/ for the default (title, ascending),
// /collections/<sort>/ and /collections/<sort>/page/<n>/ for the others. No query strings.
import type { ArchivalRecord } from "@archives-lite/core";
import { roots } from "./data.ts";
import { COLLECTION_SORTS } from "./paging.ts";
export { COLLECTION_PAGE_SIZE } from "./paging.ts";

const ja = new Intl.Collator("ja", { numeric: true });
const byTitle = (a: ArchivalRecord, b: ArchivalRecord) => ja.compare(a.title, b.title) || a.id - b.id;
/** Records without the value go last in both directions. */
function nullsLast<T>(get: (r: ArchivalRecord) => T | null | undefined, cmp: (x: T, y: T) => number, dir: 1 | -1) {
  return (a: ArchivalRecord, b: ArchivalRecord) => {
    const x = get(a), y = get(b);
    if (x == null || x === "") return y == null || y === "" ? byTitle(a, b) : 1;
    if (y == null || y === "") return -1;
    return dir * cmp(x, y) || byTitle(a, b);
  };
}
const year = (r: ArchivalRecord) => r.date_begin ?? r.date_end ?? null;

/** Sort orders; the first is the default. data.ts counts their pages in the file estimate. */
export const SORTS = [
  { key: "", label: "タイトル（昇順）", cmp: byTitle },
  { key: "title-desc", label: "タイトル（降順）", cmp: (a: ArchivalRecord, b: ArchivalRecord) => byTitle(b, a) },
  { key: "year-asc", label: "年（昇順）", cmp: nullsLast(year, (x: string, y: string) => x.localeCompare(y), 1) },
  { key: "year-desc", label: "年（降順）", cmp: nullsLast(year, (x: string, y: string) => x.localeCompare(y), -1) },
  { key: "id-asc", label: "識別子（昇順）", cmp: nullsLast((r) => r.identifier, ja.compare, 1) },
  { key: "id-desc", label: "識別子（降順）", cmp: nullsLast((r) => r.identifier, ja.compare, -1) },
] as const;

export const sortBase = (key: string) => (key ? `/collections/${key}/` : "/collections/");
export const sortedCollections = (key: string) =>
  [...roots].sort(SORTS.find((s) => s.key === key)!.cmp);
if (SORTS.length !== COLLECTION_SORTS) throw new Error("COLLECTION_SORTS in paging.ts must match SORTS");
