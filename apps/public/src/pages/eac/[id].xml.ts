// EAC-CPF authority records of the agents, generated at build time: /eac/<agent id>.xml, or, for a site with too many
// agents for its file budget, /eac/agents.xml (see eacMode in lib/data.ts). Mapping: packages/core/src/eac.ts.
import type { APIRoute } from "astro";
import { eacBody, eacParams } from "../../lib/eac-export.ts";

export const getStaticPaths = () => eacParams();

export const GET: APIRoute = ({ params }) =>
  new Response(eacBody(params.id!), { headers: { "Content-Type": "application/xml; charset=utf-8" } });
