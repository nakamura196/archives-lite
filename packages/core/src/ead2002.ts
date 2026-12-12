// EAD 2002 export (namespace urn:isbn:1-931666-22-9), one finding aid per collection, like ead3.ts.
// Not a renamed copy of EAD3: the elements differ (<eadheader> instead of <control>, <c> with no <part> inside names,
// <physdesc><extent>, <container type>, <dao xlink:href>, <legalstatus> inside <accessrestrict>, no coordinates), and
// the notes below say where EAD 2002 has no element for a field and what is written instead.
// Checked against the Library of Congress schema (https://www.loc.gov/ead/ead.xsd) with xmllint: see the test and
// docs/notes/ead2002-eac.md. Pure function, so it can run in the browser too.
//
// Differences from the EAD3 export, on purpose:
// - creators are written for every record (<origination label="creator">), not only for the root;
// - agents other than creators carry role="subject" | "source" (EAD 2002 has role on names; EAD3 export drops it);
// - dates of description and rules go to <profiledesc> for the root, to <processinfo type="..."> for components.

import type { ArchivalRecord, Agent, AgentRole, Subject } from "./model.ts";
import { childrenMap, containerList, extentList } from "./model.ts";
import { CONTAINER_TYPES, LEVEL_TO_EAD, dateEntries, escapeXml, iso639b, listNotes, para, type Ead3Input } from "./ead3.ts";
import type { ExportFile } from "./mods.ts";

export interface Ead2002Input extends Ead3Input {
  /** Public files with absolute addresses, written as <dao>. */
  files?: (ExportFile & { record_id: number })[];
  /** Who holds the material (<repository>); nothing is written when absent. */
  repositoryName?: string | null;
}

export const EAD2002_NS = "urn:isbn:1-931666-22-9";

const attr = (name: string, v: string | null | undefined) => (v ? ` ${name}="${escapeXml(v)}"` : "");
const NAME_TAG = (a: Agent) => (a.kind === "person" ? "persname" : a.kind === "family" ? "famname" : "corpname");

/**
 * One <container> per part, as in the EAD3 export: ";" separates containers, "," the levels of one container.
 * A type is given, as written, when the text starts with a container word and a number ("Box 3": type="Box", text "3"); the text
 * of a part that does not is given as it is, with no type (EAD 2002 allows that). The levels of one container point to
 * the first one with parent="...". The n-th barcode goes to the label of the first part of the n-th container as
 * "mixed_materials [barcode]": EAD 2002 has no element for it, and ArchivesSpace reads a label as "instance type [barcode]".
 */
function containers(r: ArchivalRecord, indent: string): string {
  const barcodes = containerList(r.container_barcode);
  let out = "";
  containerList(r.container).forEach((c, k) => {
    const first = `r${r.id}c${k + 1}`;
    c.split(/\s*[,、]\s*/).filter(Boolean).forEach((part, n) => {
      const m = /^([A-Za-z][A-Za-z-]*)\.?\s+(\S.*)$/.exec(part);
      const typed = m && CONTAINER_TYPES.has(m[1].toLowerCase());
      const label = n === 0 && barcodes[k] ? `mixed_materials [${barcodes[k]}]` : null;
      const link = n === 0 ? ` id="${first}"` : ` parent="${first}"`;
      out += `${indent}<container${link}${typed ? attr("type", m![1]) : ""}${attr("label", label)}>${escapeXml(typed ? m![2] : part)}</container>\n`;
    });
  });
  return out;
}

/**
 * ISAD(G) 3.4.3: codes as empty <language langcode>, then the free text, in one <langmaterial>. (For a <langmaterial> of the root with
 * no code ArchivesSpace adds the language "undetermined", so the text does not get an element of its own.)
 */
function langmaterial(r: ArchivalRecord, indent: string): string {
  const codes = (r.language ?? "").split(";").map((c) => c.trim()).filter(Boolean);
  const note = r.language_note?.trim();
  if (!codes.length && !note) return "";
  return `${indent}<langmaterial>${codes.map((c) => `<language langcode="${escapeXml(iso639b(c))}"/>`).join("")}${escapeXml(note ?? "")}</langmaterial>\n`;
}

function origination(r: ArchivalRecord, creators: { agent: Agent }[], indent: string): string {
  let out = "";
  for (const { agent } of creators) {
    const tag = NAME_TAG(agent);
    out += `${indent}<origination label="creator"><${tag}${attr("authfilenumber", agent.authority_uri)}>${escapeXml(agent.name)}</${tag}></origination>\n`;
  }
  if (r.creator_note) out += `${indent}<origination><name>${escapeXml(r.creator_note)}</name></origination>\n`;
  return out;
}

function did(
  r: ArchivalRecord,
  creators: { agent: Agent }[],
  files: Ead2002Input["files"] & {},
  repositoryName: string | null | undefined,
  indent: string,
): string {
  const i = indent + "  ";
  let out = `${indent}<did>\n`;
  if (repositoryName) out += `${i}<repository><corpname>${escapeXml(repositoryName)}</corpname></repository>\n`;
  if (r.identifier) out += `${i}<unitid>${escapeXml(r.identifier)}</unitid>\n`;
  out += `${i}<unittitle>${escapeXml(r.title)}</unittitle>\n`;
  for (const d of dateEntries(r)) out += `${i}<unitdate type="inclusive"${attr("normal", d.normal)}>${escapeXml(d.text)}</unitdate>\n`;
  // Extents, dimensions and physical facet are children of one <physdesc> in EAD 2002.
  const phys =
    extentList(r.extent).map((x) => `<extent>${escapeXml(x)}</extent>`).join("") +
    (r.dimensions ? `<dimensions>${escapeXml(r.dimensions)}</dimensions>` : "") +
    (r.physical_facet ? `<physfacet>${escapeXml(r.physical_facet)}</physfacet>` : "");
  if (phys) out += `${i}<physdesc>${phys}</physdesc>\n`;
  if (r.abstract) out += `${i}<abstract>${escapeXml(r.abstract)}</abstract>\n`;
  if (r.material_specifics) out += `${i}<materialspec>${escapeXml(r.material_specifics)}</materialspec>\n`;
  if (r.location) out += `${i}<physloc>${escapeXml(r.location)}</physloc>\n`;
  out += containers(r, i);
  out += origination(r, creators, i);
  out += langmaterial(r, i);
  for (const f of files) {
    // Always a title: ArchivesSpace refuses the whole finding aid when one <dao> has none.
    out += `${i}<dao xlink:type="simple" xlink:href="${escapeXml(f.url)}" xlink:show="new" xlink:actuate="onRequest"${attr("xlink:title", f.title?.trim() || r.title)}/>\n`;
  }
  return out + `${indent}</did>\n`;
}

/** Notes in ISAD(G) order. `processinfo` is where EAD 2002 puts the archivist's note; 3.7.2 and 3.7.3 of a component are typed. */
function notes(r: ArchivalRecord, indent: string, isRoot: boolean): string {
  // <legalstatus> exists in EAD 2002 only inside <accessrestrict>, so it shares the element with the access conditions.
  let access = "";
  if (r.access_conditions || r.legal_status) {
    const ps = (r.access_conditions ?? "").split(/\n{2,}/).filter((p) => p.trim()).map((p) => `${indent}  <p>${escapeXml(p.trim())}</p>\n`).join("");
    const ls = r.legal_status ? `${indent}  <legalstatus>${escapeXml(r.legal_status.trim())}</legalstatus>\n` : "";
    access = `${indent}<accessrestrict>\n${ps}${ls}${indent}</accessrestrict>\n`;
  }
  const typed = (type: string, text: string | null | undefined) => para("processinfo", text ?? null, indent).replace("<processinfo>", `<processinfo type="${type}">`);
  return (
    para("bioghist", r.admin_history ?? null, indent) +
    para("custodhist", r.custodial_history, indent) +
    para("acqinfo", r.acquisition_source ?? null, indent) +
    para("scopecontent", r.scope_content, indent) +
    para("appraisal", r.appraisal ?? null, indent) +
    para("accruals", r.accruals ?? null, indent) +
    para("arrangement", r.arrangement, indent) +
    access +
    para("userestrict", r.reproduction_conditions, indent) +
    para("prefercite", r.preferred_citation ?? null, indent) +
    para("phystech", r.physical_characteristics ?? null, indent) +
    para("otherfindaid", r.finding_aids ?? null, indent) +
    para("fileplan", r.file_plan ?? null, indent) +
    para("originalsloc", r.originals_location ?? null, indent) +
    para("altformavail", r.copies_location ?? null, indent) +
    para("separatedmaterial", r.separated_material ?? null, indent) +
    para("relatedmaterial", r.related_materials ?? null, indent) +
    para("bibliography", r.publication_note ?? null, indent) +
    listNotes(r, indent, escapeXml) +
    para("odd", r.notes, indent) +
    para("processinfo", r.archivist_note ?? null, indent) +
    (isRoot ? "" : typed("rules", r.rules_conventions) + typed("description_dates", r.description_dates))
  );
}

function controlaccess(
  r: ArchivalRecord,
  agents: { role: AgentRole; agent: Agent }[],
  subjects: Subject[],
  indent: string,
): string {
  const as = agents.filter((a) => a.role !== "creator");
  const hasXY = r.latitude != null && r.longitude != null;
  if (!as.length && !subjects.length && !r.place && !hasXY) return "";
  const i = indent + "  ";
  let out = `${indent}<controlaccess>\n`;
  for (const { role, agent } of as) {
    const tag = NAME_TAG(agent);
    out += `${i}<${tag}${attr("role", role)}${attr("authfilenumber", agent.authority_uri)}>${escapeXml(agent.name)}</${tag}>\n`;
  }
  for (const s of subjects) out += `${i}<subject${attr("source", s.scheme)}${attr("authfilenumber", s.authority_uri)}>${escapeXml(s.term)}</subject>\n`;
  // EAD 2002 has no element for coordinates; they go into `normal` as a geo URI (RFC 5870), the place stays the text.
  if (r.place || hasXY) {
    const geo = hasXY ? `geo:${r.latitude},${r.longitude}` : null;
    out += `${i}<geogname${attr("normal", geo)}>${escapeXml(r.place ?? `${r.latitude},${r.longitude}`)}</geogname>\n`;
  }
  return out + `${indent}</controlaccess>\n`;
}

export function toEad2002(input: Ead2002Input): string {
  const byId = new Map(input.records.map((r) => [r.id, r]));
  const root = byId.get(input.rootId);
  if (!root) throw new Error(`root ${input.rootId} not in records`);
  const kids = childrenMap(input.records);
  const agents = new Map<number, { role: AgentRole; agent: Agent }[]>();
  for (const a of input.agents ?? []) agents.set(a.record_id, [...(agents.get(a.record_id) ?? []), a]);
  const subjects = new Map<number, Subject[]>();
  for (const s of input.subjects ?? []) subjects.set(s.record_id, [...(subjects.get(s.record_id) ?? []), s.subject]);
  const files = new Map<number, NonNullable<Ead2002Input["files"]>>();
  for (const f of input.files ?? []) files.set(f.record_id, [...(files.get(f.record_id) ?? []), f]);
  const when = (input.generatedAt ?? new Date().toISOString()).slice(0, 10);

  const creatorsOf = (id: number) => (agents.get(id) ?? []).filter((a) => a.role === "creator");
  const body = (r: ArchivalRecord, indent: string, isRoot: boolean) =>
    notes(r, indent, isRoot) + controlaccess(r, agents.get(r.id) ?? [], subjects.get(r.id) ?? [], indent);

  const component = (r: ArchivalRecord, indent: string): string => {
    const level = LEVEL_TO_EAD[r.level]?.level ?? "otherlevel";
    let out = `${indent}<c level="${level}" id="r${r.id}">\n`;
    out += did(r, creatorsOf(r.id), files.get(r.id) ?? [], null, indent + "  ");
    out += body(r, indent + "  ", false);
    for (const c of kids.get(r.id) ?? []) out += component(c, indent + "  ");
    return out + `${indent}</c>\n`;
  };

  let xml = `<?xml version="1.0" encoding="UTF-8"?>\n`;
  xml += `<ead xmlns="${EAD2002_NS}" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="${EAD2002_NS} https://www.loc.gov/ead/ead.xsd">\n`;
  xml += `  <eadheader>\n`;
  // The identifier, not the number in this site: ArchivesSpace wants <eadid> unique in a repository, and every site has an r1.
  xml += `    <eadid>${escapeXml(root.identifier?.trim() || `r${root.id}`)}</eadid>\n`;
  xml += `    <filedesc>\n`;
  xml += `      <titlestmt><titleproper>${escapeXml(root.title)}</titleproper></titlestmt>\n`;
  xml += `      <publicationstmt><publisher>${escapeXml(input.agencyName)}</publisher><date normal="${when}">${when}</date></publicationstmt>\n`;
  xml += `    </filedesc>\n`;
  // ISAD(G) 3.7.3 dates of description (<creation>, as written) and 3.7.2 rules or conventions (<descrules>) of the root.
  if (root.rules_conventions || root.description_dates) {
    xml += `    <profiledesc>\n`;
    if (root.description_dates) xml += `      <creation>${escapeXml(root.description_dates)}</creation>\n`;
    if (root.rules_conventions) xml += `      <descrules>${escapeXml(root.rules_conventions)}</descrules>\n`;
    xml += `    </profiledesc>\n`;
  }
  xml += `  </eadheader>\n`;
  xml += `  <archdesc level="${LEVEL_TO_EAD[root.level]?.level ?? "otherlevel"}">\n`;
  xml += did(root, creatorsOf(root.id), files.get(root.id) ?? [], input.repositoryName, "    ");
  xml += body(root, "    ", true);
  const top = kids.get(root.id) ?? [];
  if (top.length) {
    xml += `    <dsc>\n`;
    for (const c of top) xml += component(c, "      ");
    xml += `    </dsc>\n`;
  }
  xml += `  </archdesc>\n</ead>\n`;
  return xml;
}
