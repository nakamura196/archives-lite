// OAI-PMH response files, one route for all of them. Names and meaning: src/lib/oai.ts, docs/notes/oai-pmh.md.
import type { APIRoute } from "astro";
import { oaiEnabled, plan, render, countFiles } from "../../lib/oai.ts";

export function getStaticPaths() {
  if (!oaiEnabled) return [];
  const files = plan();
  console.log(`[archives-lite] OAI-PMH: ${files.length} files`, JSON.stringify(countFiles()));
  return files.map(({ path, spec }) => ({ params: { path }, props: { spec } }));
}

export const GET: APIRoute = ({ props }) =>
  new Response(render(props.spec), { headers: { "Content-Type": "text/xml; charset=utf-8" } });
