// Lookup files for the short links /r/#<id> (pages/r/index.astro): record id -> where the record is shown,
// its own page or its row on the right page of its parent (#r<id>). One file per 1,000 ids (bucket = floor(id / 1000)),
// so a link reads a few KB, and the build gains only a few dozen files.
import type { APIRoute } from "astro";
import { records, recordHref } from "../../lib/data.ts";

export const R_BUCKET = 1000;

export function getStaticPaths() {
  const buckets = new Map<number, Record<number, string>>();
  for (const r of records) {
    const b = Math.floor(r.id / R_BUCKET);
    if (!buckets.has(b)) buckets.set(b, {});
    buckets.get(b)![r.id] = recordHref(r);
  }
  return [...buckets].map(([b, map]) => ({ params: { bucket: String(b) }, props: { map } }));
}

export const GET: APIRoute = ({ props }) =>
  new Response(JSON.stringify(props.map), { headers: { "Content-Type": "application/json" } });
