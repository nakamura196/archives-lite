// One RiC-O 1.1 file (Turtle) per published collection, generated at build time: /rico/<collection id>.ttl
// Written in both ricoMode values; mapping is in packages/core/src/rico.ts and docs/notes/rico-mapping.md.
import type { APIRoute } from "astro";
import { roots } from "../../lib/data.ts";
import { ricoCollectionBody } from "../../lib/rico-export.ts";

export function getStaticPaths() {
  return roots.map((r) => ({ params: { id: String(r.id) } }));
}

export const GET: APIRoute = ({ params }) =>
  new Response(ricoCollectionBody(Number(params.id)), { headers: { "Content-Type": "text/turtle; charset=utf-8" } });
