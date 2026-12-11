// Every name of the subjects index, for the filter box (public/name-filter.js).
import type { APIRoute } from "astro";
import { subjectRows, namesJson } from "../../lib/indexes.ts";

export const GET: APIRoute = () =>
  new Response(namesJson(subjectRows), { headers: { "Content-Type": "application/json" } });
