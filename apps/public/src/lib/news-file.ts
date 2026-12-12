// Parser of the optional news file (news.md in the site folder, env PUBLIC_NEWS_FILE). One file holds all the news:
// each "## YYYY-MM-DD Title" line starts an item and the Markdown below it is its text. No Astro imports, so tests can load it.

export interface NewsItem {
  /**
   * Last part of the item's address, /news/<id>/: "2026-12-12", then "2026-12-12-2" for a second item of that day.
   * Items of one day are numbered from the bottom of the file, so adding a new one above keeps the addresses already shared.
   */
  id: string;
  date: string;
  title: string;
  /** Markdown text below the heading; may be empty. */
  body: string;
}

const validDate = (s: string) => {
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
};

/** Items, newest first (items of one day keep the order of the file). Text above the first item is ignored. */
export function parseNews(src: string, file = "news.md"): NewsItem[] {
  const items: Omit<NewsItem, "id">[] = [];
  let fence = false;
  src.replace(/^﻿/, "").split(/\r?\n/).forEach((line, i) => {
    if (/^\s*(```|~~~)/.test(line)) fence = !fence;
    if (!fence && /^##(?!#)/.test(line)) {
      const m = line.match(/^##\s+(\d{4}-\d{2}-\d{2})\s+(.+?)\s*$/);
      if (!m || !validDate(m[1])) throw new Error(`${file} line ${i + 1}: expected "## YYYY-MM-DD Title", got "${line}"`);
      items.push({ date: m[1], title: m[2], body: "" });
    } else if (items.length > 0) {
      items[items.length - 1].body += line + "\n";
    }
  });
  const perDay = new Map<string, number>();
  return items
    .reverse()
    .map((it) => {
      const n = (perDay.get(it.date) ?? 0) + 1;
      perDay.set(it.date, n);
      return { id: `${it.date}${n > 1 ? `-${n}` : ""}`, ...it, body: it.body.trim() };
    })
    .reverse()
    .sort((a, b) => b.date.localeCompare(a.date));
}
