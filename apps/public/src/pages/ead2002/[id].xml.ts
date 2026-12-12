// One EAD 2002 file per published collection, generated at build time: /ead2002/<collection id>.xml
// The mapping is in packages/core/src/ead2002.ts. Same data and the same privacy rule as /ead/<id>.xml.
import type { APIRoute } from "astro";
import { toEad2002 } from "@archives-lite/core";
import { roots, subtree, ead3Links, exportedAt, filesOf, fileUrl, repositoryById } from "../../lib/data.ts";
import { absoluteUrl, agencyName } from "../../lib/site.ts";

export function getStaticPaths() {
  return roots.map((r) => ({ params: { id: String(r.id) } }));
}

export const GET: APIRoute = ({ params }) => {
  const rootId = Number(params.id);
  const recs = subtree(rootId);
  const links = ead3Links(new Set(recs.map((r) => r.id)));
  const files = recs.flatMap((r) =>
    filesOf(r.id).flatMap((d) => {
      const url = fileUrl(d);
      return url ? [{ record_id: r.id, title: d.title, mime: d.mime, size: d.size, url: absoluteUrl(url) }] : [];
    }),
  );
  const repoId = recs[0].repository_id;
  const xml = toEad2002({
    records: recs, rootId, agencyName, generatedAt: exportedAt, files,
    repositoryName: repoId != null ? repositoryById.get(repoId)?.name ?? null : null,
    ...links,
  });
  return new Response(xml, { headers: { "Content-Type": "application/xml; charset=utf-8" } });
};
