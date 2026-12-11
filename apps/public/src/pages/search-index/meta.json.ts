// Search index: the kanji table, counts and file sizes (a few KB). See src/lib/search-index.ts.
import type { APIRoute } from "astro";
import { searchIndex } from "../../lib/search-index.ts";

export const GET: APIRoute = () =>
  new Response(JSON.stringify(searchIndex().meta), { headers: { "Content-Type": "application/json" } });
