// OAI-PMH 2.0 responses written as plain files at build time (see docs/notes/oai-pmh.md).
// A static host cannot read "?verb=..." query strings, so these files are what a tiny Worker
// (apps/oai-worker) or a web-server rewrite rule maps requests to. File names are the contract:
//
//   identify.xml  formats.xml  sets.xml  config.json
//   <prefix>/<records|identifiers>/<all|c<collection id>>/<page>.xml
//   <prefix>/get/<record id>.xml                       (only with OAI_RECORDS=1)
//
// resumptionToken = "<prefix>.<records|identifiers>.<all|c<id>>.<page>", the file name without ".xml".
import { toEad3, escapeXml } from "@archives-lite/core";
import type { ArchivalRecord } from "@archives-lite/core";
import {
  agentsOf, ead3Links, exportedAt, recordById, recordHref, records, roots, subjectsOf, subtree,
} from "./data.ts";
import { absoluteUrl, agencyName, siteName, siteUrl } from "./site.ts";

const num = (v: string | undefined, d: number) => (v && /^\d+$/.test(v) && Number(v) > 0 ? Number(v) : d);

export const oaiEnabled = (process.env.OAI ?? "on") !== "off";
/** Per-record GetRecord files (one per record: roughly doubles the page count). */
export const withRecordFiles = process.env.OAI_RECORDS === "1";
export const recordsPerPage = num(process.env.OAI_PAGE_SIZE, 100);
export const identifiersPerPage = num(process.env.OAI_ID_PAGE_SIZE, 500);
/** EAD3 files are large (a whole collection each), so a ListRecords page of oai_ead3 holds this many. */
export const eadRecordsPerPage = num(process.env.OAI_EAD_PAGE_SIZE, 1);

/**
 * ArchivesSpace's "oai_ead" is EAD 2002 (namespace http://www.loc.gov/ead/). This site writes EAD3, a
 * different namespace, so it is offered as "oai_ead3". OAI_EAD_PREFIX=oai_ead publishes the EAD3 under
 * the ArchivesSpace name for harvesters that only ask for that name (they will receive EAD3, not EAD 2002).
 */
export const eadPrefix = process.env.OAI_EAD_PREFIX ?? "oai_ead3";
if (!/^[A-Za-z0-9_.!~*'()-]+$/.test(eadPrefix) || eadPrefix === "oai_dc") throw new Error(`bad OAI_EAD_PREFIX ${eadPrefix}`);
export const prefixes = ["oai_dc", eadPrefix] as const;

export const baseUrl = (process.env.OAI_BASE_URL ?? absoluteUrl("/oai")).replace(/\/+$/, "");
const host = new URL(siteUrl).hostname;
const repoId = process.env.OAI_REPOSITORY_ID ?? host;
const adminEmail = process.env.OAI_ADMIN_EMAIL ?? `webmaster@${host}`;
if (!process.env.OAI_ADMIN_EMAIL) console.warn(`[archives-lite] OAI: OAI_ADMIN_EMAIL not set, Identify says ${adminEmail}`);
/** Every record has this datestamp: the site is rebuilt as a whole, so the export date is the last change. */
export const datestamp = exportedAt.slice(0, 10);
export const setKey = (rootId: number) => `c${rootId}`;
export const oaiId = (id: number) => `oai:${repoId}:${id}`;

const NS = "http://www.openarchives.org/OAI/2.0/";
const XSI = "http://www.w3.org/2001/XMLSchema-instance";
// Characters XML 1.0 cannot carry; source text can contain them (copy-paste from PDFs).
const clean = (s: string) => s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF\uD800-\uDFFF]/gu, "");
const x = (s: string) => escapeXml(clean(s));

// ---- the lists a harvester pages through -------------------------------------------------------

const bySet = new Map(roots.map((r) => [r.id, subtree(r.id)]));
const allDc: ArchivalRecord[] = roots.flatMap((r) => bySet.get(r.id)!);
const listOf = (prefix: string, key: string): ArchivalRecord[] => {
  const ead = prefix === eadPrefix;
  if (key === "all") return ead ? roots : allDc;
  const id = Number(key.slice(1));
  return ead ? roots.filter((r) => r.id === id) : bySet.get(id) ?? [];
};
const perPage = (prefix: string, verb: string) =>
  verb === "identifiers" ? identifiersPerPage : prefix === eadPrefix ? eadRecordsPerPage : recordsPerPage;
const pageCountOf = (n: number, size: number) => Math.max(1, Math.ceil(n / size));
const keys = ["all", ...roots.map((r) => setKey(r.id))];

export type Spec =
  | { t: "identify" } | { t: "formats" } | { t: "sets" } | { t: "config" }
  | { t: "list"; verb: "records" | "identifiers"; prefix: string; key: string; page: number }
  | { t: "get"; prefix: string; id: number };

/** Every file to write: [path without ".xml" (or with ".json"), what to put in it]. */
export function plan(): { path: string; spec: Spec }[] {
  const out: { path: string; spec: Spec }[] = [
    { path: "identify", spec: { t: "identify" } },
    { path: "formats", spec: { t: "formats" } },
    { path: "sets", spec: { t: "sets" } },
  ];
  for (const prefix of prefixes) {
    for (const verb of ["identifiers", "records"] as const) {
      for (const key of keys) {
        const pages = pageCountOf(listOf(prefix, key).length, perPage(prefix, verb));
        for (let page = 1; page <= pages; page++) out.push({ path: `${prefix}/${verb}/${key}/${page}`, spec: { t: "list", verb, prefix, key, page } });
      }
    }
    if (withRecordFiles) for (const r of prefix === eadPrefix ? roots : records) out.push({ path: `${prefix}/get/${r.id}`, spec: { t: "get", prefix, id: r.id } });
  }
  return out;
}

/** File count by kind, for the build log and the notes. */
export function countFiles() {
  const c: Record<string, number> = {};
  for (const { path, spec } of plan()) {
    const k = spec.t === "list" ? `${spec.prefix} ${spec.verb} ${spec.key === "all" ? "all" : "set"}` : spec.t === "get" ? `${spec.prefix} get` : spec.t;
    c[k] = (c[k] ?? 0) + 1;
    void path;
  }
  return c;
}

// ---- XML ---------------------------------------------------------------------------------------

const envelope = (requestAttrs: string, body: string) =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<OAI-PMH xmlns="${NS}" xmlns:xsi="${XSI}" xsi:schemaLocation="${NS} ${NS}OAI-PMH.xsd">\n` +
  `  <responseDate>${exportedAt.replace(/\.\d+Z$/, "Z")}</responseDate>\n  <request${requestAttrs}>${x(baseUrl)}</request>\n${body}</OAI-PMH>\n`;

const header = (r: ArchivalRecord) =>
  `<header><identifier>${x(oaiId(r.id))}</identifier><datestamp>${datestamp}</datestamp>` +
  `<setSpec>${setKey(r.parent_id == null ? r.id : r.root_id ?? r.id)}</setSpec></header>`;

/** Dublin Core for one record. Mapping in docs/notes/oai-pmh.md. */
function dc(r: ArchivalRecord): string {
  const tag = (name: string, v: string | null | undefined) => (v && v.trim() ? `<dc:${name}>${x(v.trim())}</dc:${name}>` : "");
  const agents = agentsOf(r.id);
  const creators = agents.filter((a) => a.role === "creator").map((a) => a.agent.name);
  if (!creators.length && r.creator_note) creators.push(r.creator_note);
  const subjects = [...subjectsOf(r.id).map((s) => s.term), ...agents.filter((a) => a.role === "subject").map((a) => a.agent.name)];
  const parts = [
    tag("title", r.title),
    ...creators.map((c) => tag("creator", c)),
    ...subjects.map((s) => tag("subject", s)),
    tag("description", r.scope_content),
    tag("publisher", agencyName),
    tag("date", r.date_expression ?? [r.date_begin, r.date_end].filter(Boolean).join("/")),
    tag("type", r.parent_id == null ? "Collection" : r.level),
    tag("format", r.extent),
    tag("identifier", r.identifier),
    tag("identifier", absoluteUrl(recordHref(r))),
    ...(r.language ?? "").split(";").map((l) => tag("language", l.trim())),
    ...(r.parent_id != null ? [tag("relation", absoluteUrl(`/records/${r.root_id ?? r.parent_id}/`))] : []),
    tag("coverage", r.place),
    tag("rights", r.access_conditions),
  ].filter(Boolean);
  return `<oai_dc:dc xmlns:oai_dc="${NS}oai_dc/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:xsi="${XSI}" xsi:schemaLocation="${NS}oai_dc/ ${NS}oai_dc.xsd">\n${parts.map((p) => "      " + p).join("\n")}\n    </oai_dc:dc>`;
}

function ead(r: ArchivalRecord): string {
  const recs = subtree(r.id);
  const xml = toEad3({ records: recs, rootId: r.id, agencyName, generatedAt: exportedAt, ...ead3Links(new Set(recs.map((x) => x.id))) });
  return clean(xml.replace(/^<\?xml[^>]*\?>\s*/, "")).trimEnd();
}

const record = (prefix: string, r: ArchivalRecord) =>
  `    <record>\n      ${header(r)}\n      <metadata>${prefix === "oai_dc" ? "\n    " + dc(r) + "\n      " : "\n" + ead(r) + "\n      "}</metadata>\n    </record>\n`;

export const token = (prefix: string, verb: string, key: string, page: number) => `${prefix}.${verb}.${key}.${page}`;

export function render(spec: Spec): string {
  switch (spec.t) {
    case "identify":
      return envelope(' verb="Identify"',
        `  <Identify>\n    <repositoryName>${x(siteName)}</repositoryName>\n    <baseURL>${x(baseUrl)}</baseURL>\n    <protocolVersion>2.0</protocolVersion>\n` +
        `    <adminEmail>${x(adminEmail)}</adminEmail>\n    <earliestDatestamp>${datestamp}</earliestDatestamp>\n    <deletedRecord>no</deletedRecord>\n    <granularity>YYYY-MM-DD</granularity>\n` +
        `    <description>\n      <oai-identifier xmlns="${NS}oai-identifier" xmlns:xsi="${XSI}" xsi:schemaLocation="${NS}oai-identifier ${NS}oai-identifier.xsd">\n` +
        `        <scheme>oai</scheme>\n        <repositoryIdentifier>${x(repoId)}</repositoryIdentifier>\n        <delimiter>:</delimiter>\n        <sampleIdentifier>${x(oaiId(roots[0]?.id ?? 1))}</sampleIdentifier>\n      </oai-identifier>\n    </description>\n  </Identify>\n`);
    case "formats":
      return envelope(' verb="ListMetadataFormats"',
        `  <ListMetadataFormats>\n    <metadataFormat><metadataPrefix>oai_dc</metadataPrefix><schema>${NS}oai_dc.xsd</schema><metadataNamespace>${NS}oai_dc/</metadataNamespace></metadataFormat>\n` +
        `    <metadataFormat><metadataPrefix>${eadPrefix}</metadataPrefix><schema>https://www.loc.gov/ead/ead3.xsd</schema><metadataNamespace>http://ead3.archivists.org/schema/</metadataNamespace></metadataFormat>\n  </ListMetadataFormats>\n`);
    case "sets":
      return envelope(' verb="ListSets"',
        `  <ListSets>\n${roots.map((r) => `    <set><setSpec>${setKey(r.id)}</setSpec><setName>${x(r.title)}</setName></set>\n`).join("")}  </ListSets>\n`);
    case "get": {
      const r = recordById.get(spec.id)!;
      return envelope(` verb="GetRecord" identifier="${x(oaiId(r.id))}" metadataPrefix="${spec.prefix}"`,
        `  <GetRecord>\n${record(spec.prefix, r)}  </GetRecord>\n`);
    }
    case "config":
      return "";
    case "list": {
      const list = listOf(spec.prefix, spec.key);
      const size = perPage(spec.prefix, spec.verb);
      const pages = pageCountOf(list.length, size);
      const slice = list.slice((spec.page - 1) * size, spec.page * size);
      const verb = spec.verb === "records" ? "ListRecords" : "ListIdentifiers";
      const req = spec.page === 1
        ? ` verb="${verb}" metadataPrefix="${spec.prefix}"${spec.key === "all" ? "" : ` set="${spec.key}"`}`
        : ` verb="${verb}" resumptionToken="${token(spec.prefix, spec.verb, spec.key, spec.page)}"`;
      const next = spec.page < pages
        ? `    <resumptionToken>${token(spec.prefix, spec.verb, spec.key, spec.page + 1)}</resumptionToken>\n`
        : spec.page > 1 ? "    <resumptionToken/>\n" : "";
      const items = slice.map((r) => (spec.verb === "records" ? record(spec.prefix, r) : `    ${header(r)}\n`)).join("");
      return envelope(req, `  <${verb}>\n${items}${next}  </${verb}>\n`);
    }
  }
}

export const configJson = () =>
  JSON.stringify({
    datestamp, prefixes: [...prefixes], eadPrefix, records: withRecordFiles, baseUrl, repositoryIdentifier: repoId,
    sets: roots.length, recordsPerPage, identifiersPerPage, eadRecordsPerPage,
  }, null, 2) + "\n";
