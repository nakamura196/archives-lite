// A short human-readable page at /oai/index.html: where the OAI files are and how to harvest them.
import type { APIRoute } from "astro";
import { escapeXml } from "@archives-lite/core";
import { baseUrl, eadPrefix, oaiEnabled, withRecordFiles } from "../../lib/oai.ts";
import { withBase } from "../../lib/url.ts";
import { siteName } from "../../lib/site.ts";
import { roots } from "../../lib/data.ts";

export const GET: APIRoute = () => {
  const l = (p: string) => `<a href="${withBase("/oai/" + p)}">${p}</a>`;
  const first = roots[0]?.id ?? 1;
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>OAI-PMH - ${escapeXml(siteName)}</title><meta name="robots" content="noindex"></head>
<body style="font-family:sans-serif;max-width:46rem;margin:2rem auto;padding:0 1rem;line-height:1.6">
<h1>OAI-PMH</h1>
<p>Base URL for harvesters: <code>${escapeXml(baseUrl)}</code>${oaiEnabled ? "" : " (disabled in this build)"}</p>
<p>Metadata formats: <code>oai_dc</code> (Dublin Core, every record) and <code>${escapeXml(eadPrefix)}</code> (EAD3, one file per collection). Sets: one per collection (<code>c&lt;id&gt;</code>, for example <code>c${first}</code>).</p>
<p>This site is made of plain files, so a web server that does not rewrite <code>?verb=...</code> requests cannot answer OAI-PMH requests itself.
The pre-generated responses are listed below; the Worker in <code>apps/oai-worker</code> or a rewrite rule maps harvester requests to them.</p>
<ul>
<li>${l("identify.xml")} (Identify)</li><li>${l("formats.xml")} (ListMetadataFormats)</li><li>${l("sets.xml")} (ListSets)</li>
<li>${l("oai_dc/records/all/1.xml")} (ListRecords oai_dc, first page)</li>
<li>${l("oai_dc/identifiers/all/1.xml")} (ListIdentifiers oai_dc, first page)</li>
<li>${l(eadPrefix + "/records/c" + first + "/1.xml")} (ListRecords ${escapeXml(eadPrefix)}, set c${first})</li>
${withRecordFiles ? `<li>${l("oai_dc/get/" + first + ".xml")} (GetRecord)</li>` : "<li>GetRecord files were not built (OAI_RECORDS=1 builds them).</li>"}
</ul></body></html>
`;
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
};
