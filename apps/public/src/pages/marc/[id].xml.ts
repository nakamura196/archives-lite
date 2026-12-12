// One MARCXML file per published collection, generated at build time. It describes the collection as a whole.
import type { APIRoute } from "astro";
import { toMarcXml } from "@archives-lite/core";
import { roots, ead3Links, exportedAt, repositoryById, recordHref } from "../../lib/data.ts";
import { absoluteUrl, agencyName, lang } from "../../lib/site.ts";

export function getStaticPaths() {
  return roots.map((r) => ({ params: { id: String(r.id) } }));
}

export const GET: APIRoute = ({ params }) => {
  const record = roots.find((r) => r.id === Number(params.id))!;
  const xml = toMarcXml({
    record,
    agencyName,
    repositoryName: record.repository_id != null ? repositoryById.get(record.repository_id)?.name : null,
    catalogLanguage: lang,
    url: absoluteUrl(recordHref(record)),
    generatedAt: exportedAt,
    ...ead3Links(new Set([record.id])),
  });
  return new Response(xml, { headers: { "Content-Type": "application/xml; charset=utf-8" } });
};
