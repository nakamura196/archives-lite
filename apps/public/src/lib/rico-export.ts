// What the RiC-O Turtle files need: per-collection files (/rico/<id>.ttl) in all modes, and per-record
// (/rico/recordResource/<id>.ttl) and per-agent (/rico/agent/<id>.ttl) files when ricoMode === "records" (data.ts).
// All files share the same @base (${siteRoot}/rico/), so every IRI matches across collection and single-resource files.
import { toRicoAgentTurtle, toRicoRecordTurtle, toRicoTurtle } from "@archives-lite/core";
import type { ArchivalRecord, RicoFile } from "@archives-lite/core";
import {
  agentById, agents, agentsOf, children, ead3Links, exportedAt, filesOf, fileUrl,
  hasManifest, isManifestImage, manifestPath, recordById, records, repositoryById,
  ricoMode, subjectsOf, subtree,
} from "./data.ts";
import { absoluteUrl, siteRoot } from "./site.ts";

const ricoBase = () => `${siteRoot}/rico/`;

export function ricoFilesOf(r: ArchivalRecord): RicoFile[] {
  return filesOf(r.id).flatMap((d) => {
    const url = fileUrl(d);
    if (!url) return [];
    const manifest = isManifestImage(d) && hasManifest(r.id) ? absoluteUrl(manifestPath(r.id)) : null;
    return [{ d, url: absoluteUrl(url), manifest }];
  });
}

export function ricoCollectionBody(rootId: number): string {
  const recs = subtree(rootId);
  const root = recs[0];
  return toRicoTurtle({
    records: recs,
    rootId,
    ...ead3Links(new Set(recs.map((r) => r.id))),
    files: recs.flatMap(ricoFilesOf),
    repository: root.repository_id != null ? repositoryById.get(root.repository_id) ?? null : null,
    base: ricoBase(),
    generatedAt: exportedAt,
  });
}

export function ricoRecordParams() {
  if (ricoMode !== "records") return [];
  return records.map((r) => ({ params: { id: String(r.id) } }));
}

export function ricoRecordBody(recordId: number): string {
  const r = recordById.get(recordId)!;
  const parent = r.parent_id != null ? recordById.get(r.parent_id) ?? null : null;
  const siblings = parent ? (children.get(parent.id) ?? []) : [];
  const idx = parent ? siblings.findIndex((x) => x.id === r.id) : -1;
  return toRicoRecordTurtle({
    record: r,
    parent,
    prev: idx > 0 ? siblings[idx - 1] : null,
    next: idx >= 0 && idx + 1 < siblings.length ? siblings[idx + 1] : null,
    children: children.get(r.id) ?? [],
    agents: agentsOf(r.id),
    subjects: subjectsOf(r.id),
    files: ricoFilesOf(r),
    repository: r.parent_id == null && r.repository_id != null ? repositoryById.get(r.repository_id) ?? null : null,
    base: ricoBase(),
    generatedAt: exportedAt,
  });
}

export function ricoAgentParams() {
  if (ricoMode !== "records") return [];
  return agents.map((a) => ({ params: { id: String(a.id) } }));
}

export function ricoAgentBody(agentId: number): string {
  return toRicoAgentTurtle({
    agent: agentById.get(agentId)!,
    base: ricoBase(),
    generatedAt: exportedAt,
  });
}
