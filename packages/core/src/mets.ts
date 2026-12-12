// METS 1.12.1 export: one file for a whole collection. The files (digital objects) are listed in fileSec and the
// hierarchy of the description, down to the records that have files, is the logical structMap.
// ArchivesSpace writes METS for one digital object with its components (backend/app/exporters/serializers/mets.rb,
// main, read 2026-12-11), by default with MODS inside each dmdSec, and a logical and a physical structMap.
// Differences, on purpose: the unit is a collection of the description; each dmdSec carries Dublin Core, not MODS
// (a flat record is smaller: about two thirds of the MODS size on a large sample; and the richer MODS of the same records is in /mods/<id>.xml);
// only records that have files get a dmdSec (the levels above them are labelled in the structMap only);
// every <file> has MIMETYPE and SIZE when known; there is no empty amdSec and no physical structMap, because
// the order of the files within a record is the only physical order there is.
// Pure function, like toEad3.

import type { ArchivalRecord } from "./model.ts";
import { childrenMap, extentList } from "./model.ts";
import { escapeXml, iso639b } from "./ead3.ts";
import type { DescribedRecord } from "./mods.ts";
import { MAX_EXPORT_BYTES, byteLength, chunkBySize, textEl } from "./mods.ts";

export interface MetsInput {
  /** The collection's records in any order, root included (parent_id links them). */
  records: ArchivalRecord[];
  rootId: number;
  /** The records that have public files; each becomes a dmdSec and a file group. */
  described: DescribedRecord[];
  agencyName: string;
  /** Address of the collection's page (OBJID). */
  url?: string;
  generatedAt?: string;
}

/** Dublin Core (simple) of one record, inside a dmdSec. */
function dublinCore(d: DescribedRecord, ind: string): string {
  const r = d.record;
  const dc = (name: string, text: string | null | undefined) => textEl(ind, `dc:${name}`, {}, text);
  const people = (roles: string[]) => d.agents.filter((a) => roles.includes(a.role)).map((a) => dc(roles[0] === "creator" ? "creator" : "contributor", a.agent.name)).join("");
  const dates = r.date_expression ?? [...new Set([r.date_begin, r.date_end])].filter(Boolean).join("/");
  const langs = [...new Set((r.language ?? "").split(";").map((c) => iso639b(c.trim())).filter((c) => /^[a-z]{3}$/.test(c)))];
  return dc("title", r.title) + people(["creator"]) + dc("creator", r.creator_note) + people(["source"]) +
    d.agents.filter((a) => a.role === "subject").map((a) => dc("subject", a.agent.name)).join("") +
    d.subjects.map((s) => dc("subject", s.term)).join("") + dc("coverage", r.place) +
    dc("description", r.scope_content) + dc("date", dates) + dc("type", r.level) +
    extentList(r.extent).map((x) => dc("format", x)).join("") +
    [...new Set(d.files.map((f) => f.mime).filter(Boolean))].map((m) => dc("format", m)).join("") +
    dc("identifier", r.identifier) + dc("identifier", d.url) + langs.map((c) => dc("language", c)).join("") +
    dc("rights", r.access_conditions) + dc("rights", r.reproduction_conditions) +
    dc("relation", d.parent?.title);
}

/** What one record adds to the file: its dmdSec and its file group. */
function pieces(d: DescribedRecord) {
  const r = d.record;
  const dmd = `  <dmdSec ID="dmd-r${r.id}">\n    <mdWrap MDTYPE="DC">\n      <xmlData>\n${dublinCore(d, "        ")}      </xmlData>\n    </mdWrap>\n  </dmdSec>\n`;
  const files = d.files.map((f, k) => {
    const a = ` ID="${fileId(r.id, k)}"${f.mime ? ` MIMETYPE="${escapeXml(f.mime)}"` : ""}${f.size != null ? ` SIZE="${Math.round(f.size)}"` : ""}`;
    const loc = `<FLocat LOCTYPE="URL" xlink:href="${escapeXml(f.url)}"${f.title ? ` xlink:title="${escapeXml(f.title)}"` : ""}/>`;
    return `      <file${a}>\n        ${loc}\n      </file>\n`;
  }).join("");
  const grp = `    <fileGrp ID="grp-r${r.id}">\n${files}    </fileGrp>\n`;
  return { d, dmd, grp, size: byteLength(dmd) + byteLength(grp) + 160 + 60 * d.files.length }; // + its div and fptr lines
}
const fileId = (rid: number, k: number) => `f${rid}-${k + 1}`;

function assemble(input: MetsInput, list: ReturnType<typeof pieces>[]): string {
  const when = input.generatedAt ?? new Date().toISOString();
  const byId = new Map(input.records.map((r) => [r.id, r]));
  const root = byId.get(input.rootId)!;
  const described = new Map(list.map((p) => [p.d.record.id, p.d]));
  const kids = childrenMap(input.records);

  // The levels that lead to a record with files; the rest of the tree is left out.
  const keep = new Set<number>();
  for (const id of described.keys()) for (let r = byId.get(id); r && !keep.has(r.id); r = r.parent_id != null ? byId.get(r.parent_id) : undefined) keep.add(r.id);

  const div = (r: ArchivalRecord, ind: string): string => {
    const d = described.get(r.id);
    const at = ` TYPE="${escapeXml(r.level)}" LABEL="${escapeXml(r.title)}"${d ? ` DMDID="dmd-r${r.id}"` : ""}`;
    const fptr = d ? d.files.map((_, k) => `${ind}  <fptr FILEID="${fileId(r.id, k)}"/>\n`).join("") : "";
    const sub = (kids.get(r.id) ?? []).filter((c) => keep.has(c.id)).map((c) => div(c, ind + "  ")).join("");
    return `${ind}<div${at}>\n${fptr}${sub}${ind}</div>\n`;
  };

  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<mets xmlns="http://www.loc.gov/METS/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:xlink="http://www.w3.org/1999/xlink" ` +
    `xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://www.loc.gov/METS/ http://www.loc.gov/standards/mets/mets.xsd"` +
    `${input.url ? ` OBJID="${escapeXml(input.url)}"` : ""} LABEL="${escapeXml(root.title)}" TYPE="collection">\n` +
    `  <metsHdr CREATEDATE="${escapeXml(when)}">\n    <agent ROLE="CREATOR" TYPE="ORGANIZATION">\n      <name>${escapeXml(input.agencyName)}</name>\n    </agent>\n  </metsHdr>\n` +
    list.map((p) => p.dmd).join("") +
    `  <fileSec>\n${list.map((p) => p.grp).join("")}  </fileSec>\n` +
    `  <structMap TYPE="logical" LABEL="${escapeXml(root.title)}">\n${div(root, "    ")}  </structMap>\n</mets>\n`
  );
}

/** The whole file. */
export function toMets(input: MetsInput): string {
  return assemble(input, orderedPieces(input));
}

/** The same, in several files when one would be larger than `maxBytes`: each holds some of the records and the levels above them. */
export function toMetsParts(input: MetsInput, maxBytes = MAX_EXPORT_BYTES): string[] {
  const groups = chunkBySize(orderedPieces(input), (p) => p.size, maxBytes);
  return (groups.length ? groups : [[]]).map((g) => assemble(input, g));
}

/** The records with files, in the order of `records`. */
function orderedPieces(input: MetsInput) {
  const described = new Map(input.described.map((d) => [d.record.id, d]));
  return input.records.filter((r) => described.has(r.id)).map((r) => pieces(described.get(r.id)!));
}
