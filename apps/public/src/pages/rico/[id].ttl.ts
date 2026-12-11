// One RiC-O 1.1 file (Turtle) per published collection, generated at build time: /rico/<collection id>.ttl
// The mapping is in packages/core/src/rico.ts and docs/notes/rico-mapping.md.
import type { APIRoute } from "astro";
import { toRicoTurtle } from "@archives-lite/core";
import {
  roots, subtree, ead3Links, exportedAt, filesOf, fileUrl, hasManifest, isManifestImage, manifestPath, repositoryById,
} from "../../lib/data.ts";
import { absoluteUrl, siteRoot } from "../../lib/site.ts";

export function getStaticPaths() {
  return roots.map((r) => ({ params: { id: String(r.id) } }));
}

export const GET: APIRoute = ({ params }) => {
  const rootId = Number(params.id);
  const recs = subtree(rootId);
  const root = recs[0];
  const files = recs.flatMap((r) =>
    filesOf(r.id).flatMap((d) => {
      const url = fileUrl(d);
      if (!url) return [];
      const manifest = isManifestImage(d) && hasManifest(r.id) ? absoluteUrl(manifestPath(r.id)) : null;
      return [{ d, url: absoluteUrl(url), manifest }];
    }),
  );
  const ttl = toRicoTurtle({
    records: recs,
    rootId,
    ...ead3Links(new Set(recs.map((r) => r.id))),
    files,
    repository: root.repository_id != null ? repositoryById.get(root.repository_id) ?? null : null,
    base: `${siteRoot}/rico/`,
    generatedAt: exportedAt,
  });
  return new Response(ttl, { headers: { "Content-Type": "text/turtle; charset=utf-8" } });
};
