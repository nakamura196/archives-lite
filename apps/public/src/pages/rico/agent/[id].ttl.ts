// One RiC-O 1.1 file (Turtle) per agent, generated at build time when ricoMode === "records":
// /rico/agent/<id>.ttl. Mapping: packages/core/src/rico.ts and docs/notes/rico-mapping.md.
import type { APIRoute } from "astro";
import { ricoAgentBody, ricoAgentParams } from "../../../lib/rico-export.ts";

export const getStaticPaths = () => ricoAgentParams();

export const GET: APIRoute = ({ params }) =>
  new Response(ricoAgentBody(Number(params.id)), { headers: { "Content-Type": "text/turtle; charset=utf-8" } });
