// Every name of the agents index, for the filter box (public/name-filter.js).
import type { APIRoute } from "astro";
import { agentRows, namesJson } from "../../lib/indexes.ts";

export const GET: APIRoute = () =>
  new Response(namesJson(agentRows), { headers: { "Content-Type": "application/json" } });
