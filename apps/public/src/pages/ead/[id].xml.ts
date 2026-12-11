// One EAD3 file per published collection, generated at build time.
import type { APIRoute } from "astro";
import { toEad3 } from "@archives-lite/core";
import { roots, subtree, ead3Links, exportedAt } from "../../lib/data.ts";
import { agencyName } from "../../lib/site.ts";

export function getStaticPaths() {
  return roots.map((r) => ({ params: { id: String(r.id) } }));
}

export const GET: APIRoute = ({ params }) => {
  const rootId = Number(params.id);
  const recs = subtree(rootId);
  const links = ead3Links(new Set(recs.map((r) => r.id)));
  const xml = toEad3({ records: recs, rootId, agencyName, generatedAt: exportedAt, ...links });
  return new Response(xml, { headers: { "Content-Type": "application/xml; charset=utf-8" } });
};
