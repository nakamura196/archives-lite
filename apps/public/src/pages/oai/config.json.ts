// Small description of the OAI files for the Worker (datestamp, prefixes, whether GetRecord files exist).
import type { APIRoute } from "astro";
import { configJson } from "../../lib/oai.ts";

export const GET: APIRoute = () => new Response(configJson(), { headers: { "Content-Type": "application/json; charset=utf-8" } });
