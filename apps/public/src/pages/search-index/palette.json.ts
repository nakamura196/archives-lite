// Titles of every record for the quick-search palette (public/palette.js), fetched only when the
// palette is first opened. Row: [id, title, level code, first year or 0, collection id, href or 0].
// href 0 means the record's own page, /records/<id>/ (most rows), so it is not repeated.
import type { APIRoute } from "astro";
import { records, recordHref, ancestors } from "../../lib/data.ts";
import { LEVEL_LABELS, label } from "@archives-lite/core";
import { lang } from "../../lib/site.ts";
import { yearOf } from "../../lib/viz.ts";

export const GET: APIRoute = () => {
  const levels: string[] = [];
  const levelIx = new Map<string, number>();
  const rows = records.map((r) => {
    const lv = label(LEVEL_LABELS, r.level, lang);
    if (!levelIx.has(lv)) { levelIx.set(lv, levels.length); levels.push(lv); }
    const href = recordHref(r);
    const root = ancestors(r)[0]?.id ?? r.id;
    return [r.id, r.title, levelIx.get(lv), yearOf(r.date_begin ?? r.date_end), root, href === `/records/${r.id}/` ? 0 : href];
  });
  return new Response(JSON.stringify({ levels, rows }), { headers: { "Content-Type": "application/json" } });
};
