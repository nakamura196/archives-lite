// What the MODS and METS files need: the records of a collection that have public files, with their names,
// subjects and absolute addresses. Only public data is in the export, so nothing is widened here.
// A collection whose file would pass the size limit of Workers Assets (25 MiB) is cut into parts: part 1 is
// /mods/<id>.xml, part 2 is /mods/<id>-2.xml and so on (the same for /mets/).
import type { DescribedRecord } from "@archives-lite/core";
import { toMetsParts, toModsCollections } from "@archives-lite/core";
import { agentsOf, digitalRoots, exportedAt, filesOf, fileUrl, recordById, recordHref, repositoryById, subtree, subjectsOf } from "./data.ts";
import { absoluteUrl, agencyName } from "./site.ts";

function describedRecords(rootId: number): DescribedRecord[] {
  return subtree(rootId).flatMap((record) => {
    const files = filesOf(record.id).flatMap((d) => {
      const u = fileUrl(d);
      return u ? [{ title: d.title, mime: d.mime, size: d.size, url: absoluteUrl(u) }] : [];
    });
    if (!files.length) return [];
    const p = record.parent_id != null ? recordById.get(record.parent_id) : undefined;
    return [{
      record, files, agents: agentsOf(record.id), subjects: subjectsOf(record.id), url: absoluteUrl(recordHref(record)),
      parent: p ? { title: p.title, identifier: p.identifier, url: absoluteUrl(recordHref(p)) } : null,
    }];
  });
}

const cache = new Map<string, string[]>();
function parts(kind: "mods" | "mets", rootId: number): string[] {
  const key = `${kind}${rootId}`;
  if (!cache.has(key)) {
    const root = recordById.get(rootId)!;
    const records = describedRecords(rootId);
    const repo = root.repository_id != null ? repositoryById.get(root.repository_id)?.name : null;
    cache.set(key, kind === "mods"
      ? toModsCollections({ records, agencyName, repositoryName: repo })
      : toMetsParts({ records: subtree(rootId), rootId, described: records, agencyName, url: absoluteUrl(recordHref(root)), generatedAt: exportedAt }));
  }
  return cache.get(key)!;
}

/** Route parameters of every file of a kind: "<id>" for part 1, "<id>-<n>" for the others. */
export const exportParams = (kind: "mods" | "mets") =>
  digitalRoots.flatMap((r) => parts(kind, r.id).map((_, k) => ({ params: { id: k === 0 ? String(r.id) : `${r.id}-${k + 1}` } })));

export function exportBody(kind: "mods" | "mets", id: string): string {
  const [root, part] = id.split("-");
  return parts(kind, Number(root))[(part ? Number(part) : 1) - 1];
}
