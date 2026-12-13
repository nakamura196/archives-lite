// One RiC-O 1.1 file (Turtle) per published record, generated at build time when ricoMode === "records":
// /rico/recordResource/<id>.ttl. Mapping: packages/core/src/rico.ts and docs/notes/rico-mapping.md.
import type { APIRoute } from "astro";
import { ricoRecordBody, ricoRecordParams } from "../../../lib/rico-export.ts";

export const getStaticPaths = () => ricoRecordParams();

export const GET: APIRoute = ({ params }) =>
  new Response(ricoRecordBody(Number(params.id)), { headers: { "Content-Type": "text/turtle; charset=utf-8" } });
