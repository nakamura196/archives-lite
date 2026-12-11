// Agents and subjects indexes (/agents/, /subjects/), after ArchivesSpace's: sorted by name, paged,
// with a box that filters every name (public/name-filter.js reads <base>names.json, written from the
// same rows). Page 1 is <base>, page n is <base>page/<n>/.
import { AGENT_KIND_LABELS, label } from "@archives-lite/core";
import { agents, subjects, recordsOfAgent, recordsOfSubject } from "./data.ts";
import { lang, agentPath, subjectPath } from "./site.ts";

export { INDEX_PAGE_SIZE } from "./paging.ts";

export interface IndexRow {
  id: number; href: string; name: string; meta: string; count: number;
  /** Reading to sort by (agents.csv / subjects.csv sort_name), when given. */
  sortName?: string;
}

/** The two orders of an index; each is a full set of static pages (by count under <base>by-count/). */
export type IndexSort = "name" | "count";

/**
 * Sort key for names: leading brackets, punctuation and spaces are skipped, so that
 * "（近藤啓吾）" sorts under 近, not before every other name. The collator puts kanji in
 * JIS order, which follows the on-reading of the first character, not the name's own reading.
 */
const sortKey = (name: string) => name.replace(/^[\p{P}\p{S}\p{Z}\s]+/u, "") || name;
/** By sort_name when given (a kana reading sorts kanji names in reading order), else by the name itself. */
const keyOf = (r: IndexRow) => r.sortName?.trim() || sortKey(r.name);
const byName = (a: IndexRow, b: IndexRow) => ja.compare(keyOf(a), keyOf(b)) || a.id - b.id;
const byCount = (a: IndexRow, b: IndexRow) => b.count - a.count || byName(a, b);

const ja = new Intl.Collator("ja", { numeric: true });

export const agentRows: IndexRow[] = agents
  .map((a) => ({
    id: a.id,
    href: agentPath(a.id),
    name: a.name,
    meta: [label(AGENT_KIND_LABELS, a.kind, lang), a.dates, `${recordsOfAgent(a.id).length} 件`].filter(Boolean).join("・"),
    count: recordsOfAgent(a.id).length,
    ...(a.sort_name ? { sortName: a.sort_name } : {}),
  }))
  .sort(byName);
export const agentRowsByCount = [...agentRows].sort(byCount);

export const subjectRows: IndexRow[] = subjects
  .map((s) => ({
    id: s.id,
    href: subjectPath(s.id),
    name: s.term,
    meta: [s.scheme, `${recordsOfSubject(s.id).length} 件`].filter(Boolean).join("・"),
    count: recordsOfSubject(s.id).length,
    ...(s.sort_name ? { sortName: s.sort_name } : {}),
  }))
  .sort(byName);
export const subjectRowsByCount = [...subjectRows].sort(byCount);

/** names.json: [id, name, meta] per row, in index order (the href is rebuilt from the id). */
export const namesJson = (rows: IndexRow[]) => JSON.stringify(rows.map((r) => [r.id, r.name, r.meta]));
