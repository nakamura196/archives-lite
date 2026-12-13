// Loads the public export (written by scripts/export-public.mjs) once per build.
import { readFileSync, existsSync } from "node:fs";
import { exportPath as path } from "../../export-meta.mjs";
import type { Agent, AgentRole, ArchivalRecord, DigitalObject, Repository, Subject } from "@archives-lite/core";
import { childrenMap, shelfKey } from "@archives-lite/core";
import { CHILD_PAGE_SIZE, COLLECTION_PAGE_SIZE, COLLECTION_SORTS, INDEX_PAGE_SIZE, extraPages, pageCount, pagePath } from "./paging.ts";

interface Export {
  format: string;
  version: number;
  exportedAt: string;
  /** Version 2 and later: the published repositories that hold at least one public collection. */
  repositories?: Repository[];
  records: ArchivalRecord[];
  agents: Agent[];
  subjects: Subject[];
  recordAgents: { record_id: number; agent_id: number; role: AgentRole }[];
  recordSubjects: { record_id: number; subject_id: number }[];
  digitalObjects: DigitalObject[];
  /** With publish_locations: labels of the shelves public records name (code -> label). Never capacities. */
  locations?: { code: string; label: string }[];
}

// Resolved from the project folder: Astro bundles this module, so import.meta.url moves.
// EXPORT_FILE selects another export (a second site built from the same code, see package.json).
if (!existsSync(path)) {
  throw new Error("apps/public/data/export.json is missing. Run `npm run export:local` (or export:remote) first.");
}
const raw = JSON.parse(readFileSync(path, "utf8")) as Export;
if (raw.format !== "archives-lite-public-export" || ![1, 2].includes(raw.version)) throw new Error("unexpected export format");

export const exportedAt = raw.exportedAt;
export const shelfLabels = new Map((raw.locations ?? []).map((l) => [shelfKey(l.code), l.label]));
export const records = raw.records;
export const agents = raw.agents;
export const subjects = raw.subjects;

export const recordById = new Map(records.map((r) => [r.id, r]));
export const agentById = new Map(agents.map((a) => [a.id, a]));
export const subjectById = new Map(subjects.map((s) => [s.id, s]));
export const children = childrenMap(records);
export const roots = children.get(null) ?? [];
export const repositories = raw.repositories ?? [];

/**
 * Records with children (and collections) always get a page. Records without children ("leaves")
 * get a page too, unless that would push the deployment past the Workers Assets limit of 20,000
 * files: then a leaf is shown only on its parent's page, at the anchor #r<id> (at the size of the
 * full ArchivesSpace test data, 39,831 records, leaf pages would need about 46,000 files).
 * The parent's page lists every leaf in full either way, so #r<id> links keep working.
 * LEAF_PAGES=on|off forces the choice; the default "auto" compares the estimate with FILE_BUDGET.
 * HOSTING=static (any plain web server: Apache on a rental server, S3 + CloudFront, ...) has no file
 * limit, so "auto" always gives leaf pages; the default HOSTING=cloudflare keeps the Workers Assets budget.
 */
const hosting = process.env.HOSTING ?? "cloudflare";
if (hosting !== "cloudflare" && hosting !== "static") throw new Error(`HOSTING must be cloudflare or static, not ${hosting}`);
const FILE_BUDGET = hosting === "cloudflare" ? 19_000 : Number.POSITIVE_INFINITY;
const hasChildren = (r: ArchivalRecord) => (children.get(r.id)?.length ?? 0) > 0;
const branchCount = records.filter(hasChildren).length;
/** Files a build makes when every record has a page (pages, tree files, lists, copied files, index). */
const linkCounts = (ids: number[]) => {
  const m = new Map<number, number>();
  for (const id of ids) m.set(id, (m.get(id) ?? 0) + 1);
  return [...m.values()];
};
/** Pages beyond the first of agent and subject pages (their linked records are paged). */
const linkedListPages = [
  ...linkCounts(raw.recordAgents.map((l) => l.agent_id)),
  ...linkCounts(raw.recordSubjects.map((l) => l.subject_id)),
].reduce((t, n) => t + extraPages(n), 0) +
  [...children.values()].reduce((t, kids) => t + extraPages(kids.length, CHILD_PAGE_SIZE), 0);
/** A JPEG or PNG whose pixel size is known: only these go into a IIIF manifest (a canvas needs a size). */
export const isManifestImage = (d: DigitalObject) =>
  typeof d.width === "number" && typeof d.height === "number" &&
  (/^image\/(jpeg|png)$/i.test(d.mime ?? "") || /\.(jpe?g|png)(\?|#|$)/i.test(d.r2_key ?? d.url ?? ""));
const manifestCount = new Set(raw.digitalObjects.filter(isManifestImage).map((d) => d.record_id)).size;
/**
 * Files of the finding-aid and OAI-PMH pages. Same env vars and page sizes as finding-aid.ts and oai.ts
 * (those modules import this one, so the rule is repeated here rather than imported).
 */
const envNum = (v: string | undefined, d: number) => (v && /^\d+$/.test(v) && Number(v) > 0 ? Number(v) : d);
const rootSizes = roots.map((r) => subtree(r.id).length);
const faMax = envNum(process.env.PUBLIC_FINDING_AID_MAX, 1500);
const findingAidFiles = (process.env.PUBLIC_FINDING_AID ?? "on") === "off" ? 0
  : rootSizes.reduce((t, n) => t + 1 + (n > faMax ? Math.ceil(n / faMax) : 0), 0);
const oaiFiles = (() => {
  if ((process.env.OAI ?? "on") === "off") return 0;
  const idSize = envNum(process.env.OAI_ID_PAGE_SIZE, 500);
  const dcSize = envNum(process.env.OAI_PAGE_SIZE, 100);
  const eadSize = envNum(process.env.OAI_EAD_PAGE_SIZE, 1);
  const pc = (n: number, size: number) => Math.max(1, Math.ceil(n / size));
  const dcAll = rootSizes.reduce((t, n) => t + n, 0);
  const dc = pc(dcAll, idSize) + pc(dcAll, dcSize) + rootSizes.reduce((t, n) => t + pc(n, idSize) + pc(n, dcSize), 0);
  const ead = pc(roots.length, idSize) + pc(roots.length, eadSize) + roots.length * 2;
  const get = process.env.OAI_RECORDS === "1" ? dcAll + roots.length : 0;
  return 5 + dc + ead + get; // identify, formats, sets, config.json, index.html
})();
/** One container inventory page (lib/containers.ts) per collection that has a record with a container. */
const containerPages = roots.filter((r) => subtree(r.id).some((x) => x.container)).length;
/** Collections with at least one public file: each gets a MODS and a METS file (/mods/<id>.xml, /mets/<id>.xml). */
export const digitalRootIds = (() => {
  const ids = new Set<number>();
  for (const d of raw.digitalObjects) {
    if (!d.r2_key && !(d.url && /^https?:\/\//i.test(d.url))) continue; // the rule of fileUrl
    let r = recordById.get(d.record_id);
    while (r?.parent_id != null) r = recordById.get(r.parent_id);
    if (r) ids.add(r.id);
  }
  return ids;
})();
export const digitalRoots = roots.filter((r) => digitalRootIds.has(r.id));
/** Files of MODS and METS: one each per collection, more for a collection past 20 MB (about 2.5 KB a record with files, 0.25 KB a file; see lib/digital-export.ts). */
const digitalExportFiles = (() => {
  const recs = new Map<number, number>();
  for (const d of raw.digitalObjects) recs.set(d.record_id, (recs.get(d.record_id) ?? 0) + 1);
  const bytes = new Map<number, number>();
  for (const [rid, n] of recs) {
    let r = recordById.get(rid);
    while (r?.parent_id != null) r = recordById.get(r.parent_id);
    if (r && digitalRootIds.has(r.id)) bytes.set(r.id, (bytes.get(r.id) ?? 0) + 2500 + 250 * n);
  }
  return 2 * [...bytes.values()].reduce((t, b) => t + Math.max(1, Math.ceil(b / 20_000_000)), 0);
})();
// Per collection: EAD3, EAD 2002, MARCXML, JSON and RiC-O, and MODS and METS where there are files.
export const estimatedFilesWithLeafPages =
  findingAidFiles + containerPages + oaiFiles + manifestCount + records.length + branchCount + agents.length + subjects.length + 5 * roots.length + digitalExportFiles +
  raw.digitalObjects.filter((d) => d.r2_key).length + linkedListPages +
  COLLECTION_SORTS * pageCount(roots.length, COLLECTION_PAGE_SIZE) +
  2 * (pageCount(agents.length, INDEX_PAGE_SIZE) + pageCount(subjects.length, INDEX_PAGE_SIZE)) + 4 + 200; // name and count order; /data/, /about/, /timeline/, /subjects/cloud/
const leafSetting = process.env.LEAF_PAGES ?? "auto";
export const leafPages =
  leafSetting === "on" ? true : leafSetting === "off" ? false : estimatedFilesWithLeafPages <= FILE_BUDGET;
if (!leafPages) console.warn(`[archives-lite] leaf records have no pages of their own (estimate ${estimatedFilesWithLeafPages} files, budget ${FILE_BUDGET}, LEAF_PAGES=${leafSetting})`);

/**
 * Budget-dependent outputs are decided in this order, each counting the files already chosen:
 * 1. Leaf pages (LEAF_PAGES, decided above).
 * 2. EAC-CPF authority records (/eac/<agent id>.xml): one file per agent, which can be thousands (a test site has 4,237).
 *    - "files": one file per agent, when the estimate plus one file per agent fits FILE_BUDGET
 *      (always with HOSTING=static, which has no limit);
 *    - "combined": else the agents are cut into a few files of at most 20 MB (/eac/agents.xml, /eac/agents-2.xml, ...);
 *      EAC-CPF has no element for several records, so the wrapper is not standard (see packages/core/src/eac.ts);
 *    - "off": there are no agents.
 *    EAC=files|combined|off forces the choice. Agent pages link to the file only in "files" mode.
 * 3. RiC-O per-record and per-agent files (/rico/recordResource/<id>.ttl, /rico/agent/<id>.ttl):
 *    - "records": one file per published record and one per agent (in addition to the per-collection /rico/<id>.ttl files),
 *      when the estimate (including EAC files if eacMode === "files") plus records and agents fits FILE_BUDGET
 *      (always with HOSTING=static);
 *    - "collections": only the per-collection /rico/<id>.ttl files are written.
 *    RICO=records|collections|auto forces the choice.
 */
const leafRecords = records.filter((r) => r.parent_id != null && !hasChildren(r)).length;
const estimatedFilesAfterLeaf = estimatedFilesWithLeafPages - (leafPages ? 0 : leafRecords);
const eacSetting = process.env.EAC ?? "auto";
if (!["auto", "files", "combined", "off"].includes(eacSetting)) throw new Error(`EAC must be auto, files, combined or off, not ${eacSetting}`);
export const eacMode: "files" | "combined" | "off" =
  agents.length === 0 || eacSetting === "off" ? "off"
  : eacSetting === "files" || eacSetting === "combined" ? eacSetting
  : estimatedFilesAfterLeaf + agents.length <= FILE_BUDGET ? "files" : "combined";
if (eacMode === "combined") console.warn(`[archives-lite] EAC-CPF: ${agents.length} agents are written as a few combined files (estimate ${estimatedFilesAfterLeaf} + ${agents.length} files, budget ${FILE_BUDGET}, EAC=${eacSetting})`);

const estimatedFilesAfterEac = estimatedFilesAfterLeaf + (eacMode === "files" ? agents.length : 0);
const ricoSetting = process.env.RICO ?? "auto";
if (!["auto", "records", "collections"].includes(ricoSetting)) throw new Error(`RICO must be auto, records or collections, not ${ricoSetting}`);
const ricoRecordFiles = records.length + agents.length;
export const ricoMode: "records" | "collections" =
  ricoSetting === "records" || ricoSetting === "collections" ? ricoSetting
  : estimatedFilesAfterEac + ricoRecordFiles <= FILE_BUDGET ? "records" : "collections";
if (ricoMode === "collections") console.warn(`[archives-lite] RiC-O: written per collection only (estimate ${estimatedFilesAfterEac} + ${ricoRecordFiles} files, budget ${FILE_BUDGET}, RICO=${ricoSetting})`);
export const estimatedFiles = estimatedFilesAfterEac + (ricoMode === "records" ? ricoRecordFiles : 0);

export const hasOwnPage = (r: ArchivalRecord) => leafPages || r.parent_id == null || hasChildren(r);
export const pageRecords = records.filter(hasOwnPage);

/** Page (1, 2, ...) of the parent's record page that lists r among its children. */
const childIndex = new Map<number, number>();
for (const kids of children.values()) kids.forEach((k, i) => childIndex.set(k.id, i));
export const childPageOf = (r: ArchivalRecord) => Math.floor((childIndex.get(r.id) ?? 0) / CHILD_PAGE_SIZE) + 1;

/** Link to a record: its own page, or its entry on the right page of the parent's page. */
export function recordHref(r: ArchivalRecord): string {
  return hasOwnPage(r) ? `/records/${r.id}/` : `${pagePath(`/records/${r.parent_id}/`, childPageOf(r))}#r${r.id}`;
}

/** Shareable path for a record: its own page when every record has one, else the stable short link /r/#<id>. */
export function shortLinkHref(r: ArchivalRecord): string {
  return leafPages ? recordHref(r) : `/r/#${r.id}`;
}

/** Every record in tree order (collections in order, each followed by its descendants). */
export function treeOrder(): ArchivalRecord[] {
  const out: ArchivalRecord[] = [];
  const walk = (list: ArchivalRecord[]) => {
    for (const r of list) {
      out.push(r);
      walk(children.get(r.id) ?? []);
    }
  };
  walk(roots);
  return out;
}

/** Position of each record in tree order, to sort lists of linked records. */
const treePos = new Map(treeOrder().map((r, i) => [r.id, i]));
const byTree = (a: ArchivalRecord, b: ArchivalRecord) => (treePos.get(a.id) ?? 0) - (treePos.get(b.id) ?? 0);

export function ancestors(r: ArchivalRecord): ArchivalRecord[] {
  const out: ArchivalRecord[] = [];
  let p = r.parent_id != null ? recordById.get(r.parent_id) : undefined;
  while (p) {
    out.unshift(p);
    p = p.parent_id != null ? recordById.get(p.parent_id) : undefined;
  }
  return out;
}

export function subtree(rootId: number): ArchivalRecord[] {
  const out: ArchivalRecord[] = [];
  const walk = (id: number) => {
    const r = recordById.get(id);
    if (!r) return;
    out.push(r);
    for (const c of children.get(id) ?? []) walk(c.id);
  };
  walk(rootId);
  return out;
}

function group<T, K>(rows: T[], key: (t: T) => K): Map<K, T[]> {
  const m = new Map<K, T[]>();
  for (const r of rows) m.set(key(r), [...(m.get(key(r)) ?? []), r]);
  return m;
}

const agentLinksByRecord = group(raw.recordAgents, (l) => l.record_id);
const agentLinksByAgent = group(raw.recordAgents, (l) => l.agent_id);
const subjectLinksByRecord = group(raw.recordSubjects, (l) => l.record_id);
const subjectLinksBySubject = group(raw.recordSubjects, (l) => l.subject_id);
const filesByRecord = group(
  [...raw.digitalObjects].sort((a, b) => a.position - b.position || a.id - b.id),
  (d) => d.record_id,
);

export const agentsOf = (recordId: number) =>
  (agentLinksByRecord.get(recordId) ?? []).flatMap((l) => {
    const agent = agentById.get(l.agent_id);
    return agent ? [{ role: l.role, agent }] : [];
  });
export const subjectsOf = (recordId: number) =>
  (subjectLinksByRecord.get(recordId) ?? []).flatMap((l) => subjectById.get(l.subject_id) ?? []);
export const filesOf = (recordId: number) => filesByRecord.get(recordId) ?? [];
/** Records linked to an agent, in tree order (a record linked in two roles appears twice). */
export const recordsOfAgent = (agentId: number) =>
  (agentLinksByAgent.get(agentId) ?? [])
    .flatMap((l) => {
      const record = recordById.get(l.record_id);
      return record ? [{ role: l.role, record }] : [];
    })
    .sort((a, b) => byTree(a.record, b.record));
export const recordsOfSubject = (subjectId: number) =>
  (subjectLinksBySubject.get(subjectId) ?? []).flatMap((l) => recordById.get(l.record_id) ?? []).sort(byTree);

/** Links for the EAD3 generator, limited to one subtree. */
export function ead3Links(ids: Set<number>) {
  return {
    agents: raw.recordAgents
      .filter((l) => ids.has(l.record_id) && agentById.has(l.agent_id))
      .map((l) => ({ record_id: l.record_id, role: l.role, agent: agentById.get(l.agent_id)! })),
    subjects: raw.recordSubjects
      .filter((l) => ids.has(l.record_id) && subjectById.has(l.subject_id))
      .map((l) => ({ record_id: l.record_id, subject: subjectById.get(l.subject_id)! })),
  };
}

/** Whether a file is shown as a picture: by its MIME type, or by its file name when that is missing. */
export const isImage = (d: DigitalObject) =>
  (d.mime ?? "").startsWith("image/") || /\.(jpe?g|png|gif|webp|avif)$/i.test(d.r2_key ?? d.url ?? "");

/** Whether a record has a IIIF manifest: it has at least one image of known size. */
/** URL of a manifest the holding institution already publishes (CSV column iiif_manifest), or null. */
export const externalManifestOf = (recordId: number): string | null =>
  filesOf(recordId).find((d) => (d as { iiif_manifest?: boolean }).iiif_manifest && d.url)?.url ?? null;
/** A manifest is generated only when the record has none of its own: otherwise a second manifest made from
    a small thumbnail would sit next to the institution's real one under the same name. */
export const hasManifest = (recordId: number) =>
  !externalManifestOf(recordId) && filesOf(recordId).some((d) => isManifestImage(d) && fileUrl(d));
export const manifestPath = (recordId: number) => `/iiif/3/${recordId}/manifest.json`;

/** Files of every record under rootId (rootId included), in tree order, with the record each belongs to. */
export const filesUnder = (rootId: number) =>
  subtree(rootId).flatMap((record) => filesOf(record.id).map((d) => ({ record, d })));

export function fileUrl(d: DigitalObject): string | null {
  if (d.r2_key) return "/files/" + d.r2_key.split("/").map(encodeURIComponent).join("/");
  // External links come from editors; allow only http(s) so a bad value cannot run script.
  return d.url && /^https?:\/\//i.test(d.url) ? d.url : null;
}

/** What a collection card shows: records below it, files below it, and the first picture as its cover. */
export function collectionSummary(r: ArchivalRecord) {
  const all = subtree(r.id);
  const files = all.flatMap((x) => filesOf(x.id));
  const cover = files.find(isImage);
  return { count: all.length - 1, files: files.length, cover: cover ? fileUrl(cover) : null };
}
export const repositoryById = new Map(repositories.map((x) => [x.id, x]));
