// Collection tree for the record pages (public/tree.js): one file per record that has children,
// listing those children. The browser fetches a node's file only when that node is opened.
// Row: [id, title, level label, date, number of children, number of published files].
import type { APIRoute } from "astro";
import { LEVEL_LABELS, label } from "@archives-lite/core";
import { records, children, filesOf } from "../../lib/data.ts";
import { lang } from "../../lib/site.ts";

export function getStaticPaths() {
  return records
    .filter((r) => (children.get(r.id)?.length ?? 0) > 0)
    .map((r) => ({ params: { id: String(r.id) }, props: { id: r.id } }));
}

export const GET: APIRoute = ({ props }) => {
  const rows = (children.get(props.id as number) ?? []).map((c) => [
    c.id,
    c.title,
    label(LEVEL_LABELS, c.level, lang),
    c.date_expression ?? "",
    children.get(c.id)?.length ?? 0,
    filesOf(c.id).length,
  ]);
  return new Response(JSON.stringify(rows), { headers: { "Content-Type": "application/json" } });
};
