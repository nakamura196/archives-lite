// Search index: shards (d<n>.json), year files (y<decade>s.json, y<year>.json) and key files (k<n>.json).
// See src/lib/search-index.ts.
import type { APIRoute } from "astro";
import { searchIndex } from "../../lib/search-index.ts";

export function getStaticPaths() {
  const { shards, keyFiles, yearFiles } = searchIndex();
  return [
    ...shards.map((body, n) => ({ params: { file: `d${n}` }, props: { body } })),
    ...yearFiles.map((f) => ({ params: { file: f.name }, props: { body: f.body } })),
    ...keyFiles.map((body, n) => ({ params: { file: `k${n}` }, props: { body } })),
  ];
}

export const GET: APIRoute = ({ props }) =>
  new Response(JSON.stringify(props.body), { headers: { "Content-Type": "application/json" } });
