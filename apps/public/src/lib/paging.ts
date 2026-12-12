// Static paging for long lists (records linked to an agent or subject, and so on), after
// ArchivesSpace's public interface, which pages them. No query strings: page 1 is the list's
// own URL, page n is <base>page/<n>/, so the first page keeps its old address.
import { displayConfig, displayFile } from "./display-file.ts";

/** Rows per page. ArchivesSpace shows 10; 20 halves the number of files a build makes. */
export const PAGE_SIZE = 20;

/**
 * Children per page of a record page (display.yml child_page_size, default 50). Records without their own page
 * are shown there in full (anchor #r<id>), so this also decides on which page such a record sits. public/tree.js and
 * public/search.js get it from the page (data-child-page-size) and from the search index.
 */
export const CHILD_PAGE_SIZE: number = (() => {
  const v = displayConfig?.child_page_size;
  if (v == null) return 50;
  const n = Number(v);
  if (!Number.isInteger(n) || n < 10 || n > 1000) throw new Error(`${displayFile}: child_page_size must be a whole number from 10 to 1000 (got "${v}")`);
  return n;
})();

/** Collection cards per page on /collections/ (a multiple of 2, 3 and 4, so the card grid fills its rows). */
export const COLLECTION_PAGE_SIZE = 24;
/** Sort orders of /collections/, each a full set of pages (src/lib/collections.ts). */
export const COLLECTION_SORTS = 6;

/**
 * Files per page of /digital/<collection>/. One page per collection held 18,760 thumbnails (15 MB of HTML)
 * on the NAJ demo, too much for a phone; 500 keeps a page near 400 KB of HTML.
 */
export const DIGITAL_PAGE_SIZE = 500;

/** Names per page of the agents and subjects indexes (one line each, so more than ArchivesSpace's 10). */
export const INDEX_PAGE_SIZE = 50;

export const pageCount = (rows: number, size = PAGE_SIZE) => Math.max(1, Math.ceil(rows / size));

export const pagePath = (base: string, n: number) => (n <= 1 ? base : `${base}page/${n}/`);

/** Static paths for every page of one list: page 1 has no `page` param. */
export function pageParams(rows: number, size = PAGE_SIZE): { page: string | undefined; n: number }[] {
  return Array.from({ length: pageCount(rows, size) }, (_, i) => ({
    page: i === 0 ? undefined : `page/${i + 1}`,
    n: i + 1,
  }));
}

/** Files that paging adds beyond the first page, for the file-budget estimate. */
export const extraPages = (rows: number, size = PAGE_SIZE) => pageCount(rows, size) - 1;

/** "21〜40 件目を表示", or "41 件目を表示" when the page holds one row. */
export const rangeText = (from: number, shown: number, order = "（資料群の構成の順）") =>
  `${shown > 1 ? `${from + 1}〜${from + shown}` : from + 1} 件目を表示${order}`;
