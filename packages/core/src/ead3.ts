// EAD3 export. Pure function so that it can run in the browser:
// building a large finding aid inside a free-plan Worker would exceed its 10 ms CPU budget.

import type { Agent, AgentRole, ArchivalRecord, Subject } from "./model.ts";
import { childrenMap, containerList, extentList } from "./model.ts";
import { bibliographyList, indexEntries } from "./notes-list.ts";

export interface Ead3Input {
  records: ArchivalRecord[]; // the whole subtree, root included
  rootId: number;
  agents?: { record_id: number; role: AgentRole; agent: Agent }[];
  subjects?: { record_id: number; subject: Subject }[];
  agencyName: string;
  generatedAt?: string;
}

export function escapeXml(s: string): string {
  return s.replace(/[&<>"']/g, (c) =>
    c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : c === '"' ? "&quot;" : "&apos;",
  );
}

export const LEVEL_TO_EAD: Record<string, { level: string; otherlevel?: string }> = {
  fonds: { level: "fonds" },
  collection: { level: "collection" },
  subfonds: { level: "subfonds" },
  series: { level: "series" },
  subseries: { level: "subseries" },
  file: { level: "file" },
  item: { level: "item" },
};

export function para(tag: string, text: string | null, indent: string): string {
  if (!text) return "";
  const ps = text
    .split(/\n{2,}/)
    .map((p) => `${indent}  <p>${escapeXml(p.trim())}</p>`)
    .join("\n");
  return `${indent}<${tag}>\n${ps}\n${indent}</${tag}>\n`;
}

/**
 * The dates of a record as written in EAD (also EAD 2002): one entry per date range. With several ranges the date text
 * goes with each range when it has as many ";"-separated parts, else it is given once on its own (no `normal`) and the
 * ranges carry their normalised form.
 */
export function dateEntries(r: ArchivalRecord): { normal: string | null; text: string }[] {
  const ranges = r.dates ?? (r.date_begin || r.date_end ? [{ begin: r.date_begin, end: r.date_end }] : []);
  const texts = (r.date_expression ?? "").split(";").map((t) => t.trim());
  const own = ranges.length === 1 || (ranges.length > 1 && texts.length === ranges.length);
  const out: { normal: string | null; text: string }[] = [];
  if (!own && r.date_expression) out.push({ normal: null, text: r.date_expression });
  ranges.forEach((d, k) => {
    const normal = d.begin && d.end && d.begin !== d.end ? `${d.begin}/${d.end}` : d.begin ?? d.end;
    const text = own && r.date_expression ? (ranges.length === 1 ? r.date_expression : texts[k]) : `${d.begin ?? ""}/${d.end ?? ""}`;
    out.push({ normal: normal ?? null, text });
  });
  return out;
}

function did(r: ArchivalRecord, indent: string): string {
  const i = indent + "  ";
  let out = `${indent}<did>\n`;
  if (r.identifier) out += `${i}<unitid>${escapeXml(r.identifier)}</unitid>\n`;
  out += `${i}<unittitle>${escapeXml(r.title)}</unittitle>\n`;
  for (const d of dateEntries(r)) out += `${i}<unitdate${d.normal ? ` normal="${d.normal}"` : ""}>${escapeXml(d.text)}</unitdate>\n`;
  for (const x of extentList(r.extent)) out += `${i}<physdesc>${escapeXml(x)}</physdesc>\n`;
  if (r.abstract) out += `${i}<abstract>${escapeXml(r.abstract)}</abstract>\n`;
  // EAD3 has physfacet and dimensions only inside <physdescstructured>, which needs a quantity and a unit type;
  // free text goes in <physdesc> with a localtype instead.
  if (r.dimensions) out += `${i}<physdesc localtype="dimensions">${escapeXml(r.dimensions)}</physdesc>\n`;
  if (r.physical_facet) out += `${i}<physdesc localtype="physfacet">${escapeXml(r.physical_facet)}</physdesc>\n`;
  if (r.material_specifics) out += `${i}<materialspec>${escapeXml(r.material_specifics)}</materialspec>\n`;
  if (r.location) out += `${i}<physloc>${escapeXml(r.location)}</physloc>\n`;
  out += containers(r, i);
  if (r.creator_note) out += `${i}<origination><name><part>${escapeXml(r.creator_note)}</part></name></origination>\n`;
  out += langmaterial(r, i);
  out += `${indent}</did>\n`;
  return out;
}

/**
 * One <container> per part: ";" separates containers, "," the levels of one container ("Box 3, Folder 12" = folder 12
 * in box 3). A localtype is given when the text starts with a plain English
 * container word and a number ("Box 3", "Folder 12a": box, folder, reel, volume, ...); otherwise the text is
 * given as it is. The n-th barcode of container_barcode becomes containerid of the first part of the n-th container.
 */
export const CONTAINER_TYPES = new Set(["box", "folder", "file", "reel", "volume", "item", "case", "drawer", "envelope", "tube", "roll", "album", "carton", "package", "bundle", "map-case", "frame", "oversize", "shelf", "binder", "book"]);
function containers(r: ArchivalRecord, indent: string): string {
  const barcodes = containerList(r.container_barcode);
  return containerList(r.container)
    .flatMap((c, k) => c.split(/\s*[,、]\s*/).filter(Boolean).map((part, n) => ({ c: part, barcode: n === 0 ? barcodes[k] : undefined })))
    .map(({ c, barcode }) => {
      const m = /^([A-Za-z][A-Za-z-]*)\.?\s+\S/.exec(c);
      const type = m && CONTAINER_TYPES.has(m[1].toLowerCase()) ? m[1].toLowerCase() : null;
      const id = barcode ? ` containerid="${escapeXml(barcode)}"` : "";
      return `${indent}<container${type ? ` localtype="${type}"` : ""}${id}>${escapeXml(c)}</container>\n`;
    })
    .join("");
}

/** ISAD(G) 3.4.3: ISO 639 codes as <language langcode>, the free text as a descriptive note. */
function langmaterial(r: ArchivalRecord, indent: string): string {
  const codes = (r.language ?? "").split(";").map((c) => c.trim()).filter(Boolean);
  const note = r.language_note?.trim();
  if (!codes.length && !note) return "";
  const i = indent + "  ";
  let out = `${indent}<langmaterial>\n`;
  if (codes.length) {
    for (const c of codes) out += `${i}<language langcode="${escapeXml(iso639b(c))}"/>\n`;
    if (note) out += `${i}<descriptivenote><p>${escapeXml(note)}</p></descriptivenote>\n`;
  } else out += `${i}<language>${escapeXml(note!)}</language>\n`; // EAD3 needs one <language>; the text goes in it
  return out + `${indent}</langmaterial>\n`;
}

/** ISO 639-1 -> ISO 639-2/B for common languages; other codes are returned as given. */
const ISO639_1_TO_2B: Record<string, string> = {
  ja: "jpn", en: "eng", zh: "chi", ko: "kor", fr: "fre", de: "ger", es: "spa", it: "ita", ru: "rus", pt: "por",
  nl: "dut", la: "lat", ar: "ara", el: "gre", he: "heb", vi: "vie", th: "tha", id: "ind", ms: "may", mn: "mon",
  sa: "san", bo: "tib", pl: "pol", sv: "swe", da: "dan", no: "nor", fi: "fin", cs: "cze", hu: "hun", tr: "tur",
  uk: "ukr", fa: "per", hi: "hin", ca: "cat", eo: "epo",
};
export function iso639b(code: string): string {
  return ISO639_1_TO_2B[code] ?? code;
}

/**
 * The list notes: <bibliography> with one <bibref> per line, <index> with one <indexentry> per line. `term` writes the
 * content of <name>: EAD3 wants a <part>, EAD 2002 (ead2002.ts) has the text itself.
 */
export function listNotes(r: ArchivalRecord, indent: string, term = (t: string) => `<part>${escapeXml(t)}</part>`): string {
  const i = indent + "  ";
  let out = "";
  const refs = bibliographyList(r.bibliography);
  if (refs.length) out += `${indent}<bibliography>\n${refs.map((b) => `${i}<bibref>${escapeXml(b)}</bibref>\n`).join("")}${indent}</bibliography>\n`;
  const entries = indexEntries(r.index);
  if (entries.length) {
    out += `${indent}<index>\n`;
    for (const e of entries) {
      // A term can be a name, a subject or a title; <name> is the element for any of them. One reference is a <ref>, several a <ptrgrp>.
      const ref = e.refs.length === 1 ? `<ref>${escapeXml(e.refs[0])}</ref>` : e.refs.length ? `<ptrgrp>${e.refs.map((x) => `<ref>${escapeXml(x)}</ref>`).join("")}</ptrgrp>` : "";
      out += `${i}<indexentry><name>${term(e.term)}</name>${ref}</indexentry>\n`;
    }
    out += `${indent}</index>\n`;
  }
  return out;
}

function descriptiveNotes(r: ArchivalRecord, indent: string, isRoot = false): string {
  // ISAD(G) order. 3.7.2 and 3.7.3 of the root go to <control>; those of components to <processinfo>.
  return (
    para("bioghist", r.admin_history ?? null, indent) +
    para("custodhist", r.custodial_history, indent) +
    para("acqinfo", r.acquisition_source ?? null, indent) +
    para("scopecontent", r.scope_content, indent) +
    para("appraisal", r.appraisal ?? null, indent) +
    para("accruals", r.accruals ?? null, indent) +
    para("arrangement", r.arrangement, indent) +
    para("accessrestrict", r.access_conditions, indent) +
    para("userestrict", r.reproduction_conditions, indent) +
    para("legalstatus", r.legal_status ?? null, indent) +
    para("prefercite", r.preferred_citation ?? null, indent) +
    para("phystech", r.physical_characteristics ?? null, indent) +
    para("otherfindaid", r.finding_aids ?? null, indent) +
    para("fileplan", r.file_plan ?? null, indent) +
    para("originalsloc", r.originals_location ?? null, indent) +
    para("altformavail", r.copies_location ?? null, indent) +
    para("separatedmaterial", r.separated_material ?? null, indent) +
    para("relatedmaterial", r.related_materials ?? null, indent) +
    para("bibliography", r.publication_note ?? null, indent) +
    listNotes(r, indent) +
    para("odd", r.notes, indent) +
    para("processinfo", r.archivist_note ?? null, indent) +
    (isRoot ? "" : para("processinfo", r.rules_conventions ?? null, indent).replace("<processinfo>", '<processinfo localtype="rules">')) +
    (isRoot ? "" : para("processinfo", r.description_dates ?? null, indent).replace("<processinfo>", '<processinfo localtype="description_dates">'))
  );
}

/** A place with WGS 84 coordinates, as <geogname> in <controlaccess>. */
function geogname(r: ArchivalRecord, indent: string): string {
  const hasXY = r.latitude != null && r.longitude != null;
  if (!r.place && !hasXY) return "";
  const xy = hasXY ? `<geographiccoordinates coordinatesystem="WGS84">${r.latitude},${r.longitude}</geographiccoordinates>` : "";
  return `${indent}<geogname><part>${escapeXml(r.place ?? `${r.latitude},${r.longitude}`)}</part>${xy}</geogname>\n`;
}

function controlaccess(
  r: ArchivalRecord,
  agents: Map<number, { role: AgentRole; agent: Agent }[]>,
  subjects: Map<number, Subject[]>,
  indent: string,
): string {
  const id = r.id;
  const as = (agents.get(id) ?? []).filter((a) => a.role !== "creator");
  const ss = subjects.get(id) ?? [];
  const i = indent + "  ";
  const geo = geogname(r, i);
  if (!as.length && !ss.length && !geo) return "";
  let out = `${indent}<controlaccess>\n`;
  for (const { agent } of as) {
    const tag = agent.kind === "person" ? "persname" : agent.kind === "family" ? "famname" : "corpname";
    const ident = agent.authority_uri ? ` identifier="${escapeXml(agent.authority_uri)}"` : "";
    out += `${i}<${tag}${ident}><part>${escapeXml(agent.name)}</part></${tag}>\n`;
  }
  for (const s of ss) {
    const ident = s.authority_uri ? ` identifier="${escapeXml(s.authority_uri)}"` : "";
    const src = s.scheme ? ` source="${escapeXml(s.scheme)}"` : "";
    out += `${i}<subject${src}${ident}><part>${escapeXml(s.term)}</part></subject>\n`;
  }
  return out + geo + `${indent}</controlaccess>\n`;
}

export function toEad3(input: Ead3Input): string {
  const byId = new Map(input.records.map((r) => [r.id, r]));
  const root = byId.get(input.rootId);
  if (!root) throw new Error(`root ${input.rootId} not in records`);
  const kids = childrenMap(input.records);
  const agents = new Map<number, { role: AgentRole; agent: Agent }[]>();
  for (const a of input.agents ?? []) agents.set(a.record_id, [...(agents.get(a.record_id) ?? []), a]);
  const subjects = new Map<number, Subject[]>();
  for (const s of input.subjects ?? []) subjects.set(s.record_id, [...(subjects.get(s.record_id) ?? []), s.subject]);

  const creators = (agents.get(root.id) ?? []).filter((a) => a.role === "creator");
  const when = input.generatedAt ?? new Date().toISOString();

  const component = (r: ArchivalRecord, indent: string): string => {
    const lv = LEVEL_TO_EAD[r.level] ?? { level: "otherlevel", otherlevel: r.level };
    const other = lv.otherlevel ? ` otherlevel="${escapeXml(lv.otherlevel)}"` : "";
    let out = `${indent}<c level="${lv.level}"${other} id="r${r.id}">\n`;
    out += did(r, indent + "  ");
    out += descriptiveNotes(r, indent + "  ");
    out += controlaccess(r, agents, subjects, indent + "  ");
    for (const c of kids.get(r.id) ?? []) out += component(c, indent + "  ");
    return out + `${indent}</c>\n`;
  };

  const lv = LEVEL_TO_EAD[root.level] ?? { level: "otherlevel" };
  let xml = `<?xml version="1.0" encoding="UTF-8"?>\n`;
  xml += `<ead xmlns="http://ead3.archivists.org/schema/">\n`;
  xml += `  <control>\n`;
  xml += `    <recordid>r${root.id}</recordid>\n`;
  xml += `    <filedesc><titlestmt><titleproper>${escapeXml(root.title)}</titleproper></titlestmt></filedesc>\n`;
  xml += `    <maintenancestatus value="derived"/>\n`;
  xml += `    <maintenanceagency><agencyname>${escapeXml(input.agencyName)}</agencyname></maintenanceagency>\n`;
  // ISAD(G) 3.7.2 rules or conventions, 3.7.3 dates of description (as written).
  if (root.rules_conventions) xml += `    <conventiondeclaration><citation>${escapeXml(root.rules_conventions)}</citation></conventiondeclaration>\n`;
  const described = root.description_dates
    ? `<maintenanceevent><eventtype value="created"/><eventdatetime>${escapeXml(root.description_dates)}</eventdatetime><agenttype value="human"/><agent>${escapeXml(input.agencyName)}</agent></maintenanceevent>`
    : "";
  xml += `    <maintenancehistory>${described}<maintenanceevent><eventtype value="derived"/><eventdatetime standarddatetime="${when}">${when}</eventdatetime><agenttype value="machine"/><agent>archives-lite</agent></maintenanceevent></maintenancehistory>\n`;
  xml += `  </control>\n`;
  xml += `  <archdesc level="${lv.level}">\n`;
  let rootDid = did(root, "    ");
  if (creators.length) {
    const orig = creators
      .map(({ agent }) => {
        const tag = agent.kind === "person" ? "persname" : agent.kind === "family" ? "famname" : "corpname";
        return `      <origination><${tag}><part>${escapeXml(agent.name)}</part></${tag}></origination>\n`;
      })
      .join("");
    rootDid = rootDid.replace(/    <\/did>\n$/, `${orig}    </did>\n`);
  }
  xml += rootDid;
  xml += descriptiveNotes(root, "    ", true);
  xml += controlaccess(root, agents, subjects, "    ");
  const top = kids.get(root.id) ?? [];
  if (top.length) {
    xml += `    <dsc>\n`;
    for (const c of top) xml += component(c, "      ");
    xml += `    </dsc>\n`;
  }
  xml += `  </archdesc>\n</ead>\n`;
  return xml;
}
