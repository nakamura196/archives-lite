// IIIF Presentation 3 manifest of a record, generated at build time: /iiif/3/<record id>/manifest.json
import type { APIRoute } from "astro";
import { records, hasManifest } from "../../../../lib/data.ts";
import { buildManifest } from "../../../../lib/iiif.ts";

export function getStaticPaths() {
  return records.filter((r) => hasManifest(r.id)).map((r) => ({ params: { id: String(r.id) }, props: { id: r.id } }));
}

export const GET: APIRoute = ({ props }) => {
  const r = records.find((x) => x.id === props.id)!;
  return new Response(JSON.stringify(buildManifest(r), null, 2), { headers: { "Content-Type": "application/ld+json; charset=utf-8" } });
};
