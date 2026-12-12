// export.json -> ArchivesSpace "Load via Spreadsheet" CSV (bulk import of archival objects).
//
// Target: ArchivesSpace v4.2.1 (latest release, 2026-12), template
// frontend/public/bulk_import_templates/bulk_import_template.csv and the reader in
// backend/app/lib/bulk_import/import_archival_objects.rb. The reader finds the header row by
// "ArchivesSpace field code" in the first cell, reads every later row whose first cell is empty, and looks
// columns up by their code, so only the columns used here are written (any order; a second, human-readable
// header row is added as in the template). See docs/notes/crosswalk.md for the field mapping and the limits.
//
// Limit: the spreadsheet adds archival objects UNDER AN EXISTING RESOURCE. The collection's root record is
// not written as a row; it must already exist in ArchivesSpace (identified by its EAD ID or URI).

import { childrenMap, extentList, type Agent, type ArchivalRecord, type Subject } from "../model.ts";
import { iso639b } from "../ead3.ts";
import type { PublicExport } from "./format.ts";
import { stringifyCsv } from "./text.ts";

export interface AspaceBulkOptions {
  /** The collection to write (its root record). Default: the only root in the export. */
  rootId?: number;
  /** EAD ID of the resource in ArchivesSpace. Default: the root's identifier. */
  eadId?: string;
  /** URI of the resource (/repositories/2/resources/1); used instead of the EAD ID when given. */
  resourceUri?: string;
}

export interface AspaceBulkResult {
  csv: string;
  rows: number;
  problems: string[];
  /** Links beyond the template's fixed slots (people 5, families 2, corporate 3, subjects 2). */
  overflow: { records: number; agentLinks: number; subjectLinks: number; droppedSubjects: number };
}

/** Slots in the v4.2.1 template. More columns are added when needed: the reader loops over agent slots
 *  until one is empty (process_agents) and reads subject slots 1..10 (process_subjects). */
const TEMPLATE_SLOTS = { people: 5, families: 2, corporate_entities: 3, subject: 2 };
const SUBJECT_MAX = 10;
/** The template has two date groups and two extent groups (begin, begin_2; number, number_2). The reader also loops
 *  over further ones (create_dates, process_extents) until a group is empty, so more are added when needed. */
const TEMPLATE_GROUPS = 2;
const DATE_COLUMNS = ["dates_label", "begin", "end", "date_type", "expression"];
const EXTENT_COLUMNS = ["portion", "number", "extent_type"];
/** The extent types of a new v4.2.1 (extent_extent_type in 001_create_base_schema.rb; no later migration adds any). The
 *  reader drops an extent of any other type (cv_list.rb), with an error only in the job log. It also accepts the label of a
 *  type, but that depends on the interface language and local translations, so labels are not counted as known here. */
const DEFAULT_EXTENT_TYPES = new Set(["cassettes", "cubic_feet", "gigabytes", "leaves", "linear_feet", "megabytes",
  "photographic_prints", "photographic_slides", "reels", "sheets", "terabytes", "volumes"]);
/** Types named in the message; a catalogue with free text after the number can have very many. */
const EXTENT_TYPES_SHOWN = 20;
/** Column code of the n-th group (from 1): "begin", "begin_2", "begin_3"... */
const nth = (code: string, n: number) => (n === 1 ? code : `${code}_${n}`);
const AGENT_TYPE: Record<Agent["kind"], "people" | "families" | "corporate_entities"> = {
  person: "people", family: "families", corporate: "corporate_entities",
};

/** Notes are checked as XML by ArchivesSpace (wellformed); plain text must be escaped. */
const xmlText = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function exportToAspaceBulk(data: PublicExport, opts: AspaceBulkOptions = {}): AspaceBulkResult {
  const problems: string[] = [];
  const ids = new Set(data.records.map((r) => r.id));
  const roots = data.records.filter((r) => r.parent_id == null || !ids.has(r.parent_id));
  const root = opts.rootId != null ? data.records.find((r) => r.id === opts.rootId) : roots.length === 1 ? roots[0] : undefined;
  if (!root) {
    throw new Error(opts.rootId != null
      ? `record ${opts.rootId} is not in the export`
      : `the export has ${roots.length} collections; choose one (rootId / --aspace-root): ${roots.map((r) => `${r.id} ${r.identifier ?? r.title}`).join(", ")}`);
  }
  const eadId = opts.resourceUri ? "" : opts.eadId ?? root.identifier ?? "";
  if (!opts.resourceUri && !eadId) problems.push(`the root record ${root.id} has no identifier; give the resource's EAD ID or URI`);

  const agents = new Map(data.agents.map((a) => [a.id, a]));
  const subjects = new Map(data.subjects.map((s) => [s.id, s]));
  const kids = childrenMap(data.records);

  // Rows in tree order, with depth below the root (children of the root = 1).
  const rows: { r: ArchivalRecord; depth: number }[] = [];
  const walk = (id: number, depth: number) => {
    for (const c of kids.get(id) ?? []) {
      rows.push({ r: c, depth });
      walk(c.id, depth + 1);
    }
  };
  walk(root.id, 1);

  const cells: Record<string, string>[] = [];
  const slots = { people: TEMPLATE_SLOTS.people, families: TEMPLATE_SLOTS.families, corporate_entities: TEMPLATE_SLOTS.corporate_entities, subject: TEMPLATE_SLOTS.subject };
  let langSlots = 1;
  let dateSlots = 1;
  let extentSlots = 1;
  const overflow = { records: 0, agentLinks: 0, subjectLinks: 0, droppedSubjects: 0 };
  let otherRoles = 0;
  let creatorNotesMerged = 0;
  let coordinatesLost = 0;
  let indexLost = 0;
  let extentAsNote = 0;
  let dateTextApart = 0;
  let manyDates = 0;
  let manyExtents = 0;
  const newExtentTypes = new Map<string, number>();

  for (const { r, depth } of rows) {
    const c: Record<string, string> = {
      collection_id: root.identifier ?? "",
      ead: eadId,
      res_uri: opts.resourceUri ?? "",
      title: r.title,
      unit_id: r.identifier ?? "",
      hierarchy: String(depth),
      level: r.level,
      publish: r.published ? "1" : "0",
    };

    // 3.1.3 dates
    // One date group per range. As in EAD3 (ead3.ts), the date text is shared out among several ranges when it has as
    // many ";"-separated parts; else it is a date of its own, before the ranges.
    const ranges: { begin: string | null; end: string | null; text?: string | null }[] =
      r.dates ?? (r.date_begin || r.date_end || r.date_expression ? [{ begin: r.date_begin, end: r.date_end }] : []);
    const texts = (r.date_expression ?? "").split(";").map((t) => t.trim());
    let dates = ranges;
    if (ranges.length === 1) dates = [{ ...ranges[0], text: r.date_expression }];
    else if (ranges.length > 1 && texts.length === ranges.length) dates = ranges.map((d, k) => ({ ...d, text: texts[k] }));
    else if (ranges.length > 1 && r.date_expression) {
      dates = [{ begin: null, end: null, text: r.date_expression }, ...ranges];
      dateTextApart++;
    }
    dates.forEach((d, k) => {
      const set = (code: string, value: string) => (c[nth(code, k + 1)] = value);
      const b = d.begin ?? d.end;
      const e = d.end && d.end !== b ? d.end : null;
      set("dates_label", "creation");
      if (b) set("begin", b);
      if (e) set("end", e);
      // A text covering several ranges is not a single date.
      set("date_type", e || (!b && ranges.length > 1) ? "inclusive" : "single");
      if (d.text) set("expression", d.text);
    });
    dateSlots = Math.max(dateSlots, dates.length);
    if (dates.length > TEMPLATE_GROUPS) manyDates++;
    // 3.1.5 extent: each "<number> <type>" becomes an extent group; other text a physical description note.
    const exts = extentList(r.extent);
    const notes: Record<string, { text: string; label?: string; merged?: boolean }> = {};
    const otherExtents: string[] = [];
    let extentCount = 0;
    for (const ext of exts) {
      const m = ext.includes("\n") ? null : /^(\d+(?:\.\d+)?)\s*(\S.*)$/.exec(ext);
      if (!m) {
        otherExtents.push(ext);
        continue;
      }
      const n = ++extentCount;
      c[nth("portion", n)] = exts.length > 1 ? "part" : "whole";
      c[nth("number", n)] = m[1];
      c[nth("extent_type", n)] = m[2];
      if (!DEFAULT_EXTENT_TYPES.has(m[2])) newExtentTypes.set(m[2], (newExtentTypes.get(m[2]) ?? 0) + 1);
    }
    extentSlots = Math.max(extentSlots, extentCount);
    if (extentCount > TEMPLATE_GROUPS) manyExtents++;
    if (otherExtents.length) notes.physdesc = { text: otherExtents.join("; ") };
    extentAsNote += otherExtents.length;
    // 3.4.3 languages: l_lang, l_lang_2, ...; the note goes with the first.
    const langs = (r.language ?? "").split(";").map((x) => x.trim()).filter(Boolean).map(iso639b);
    langs.forEach((code, i) => (c[i === 0 ? "l_lang" : `l_lang_${i + 1}`] = code));
    langSlots = Math.max(langSlots, langs.length);
    if (r.language_note) c.n_langmaterial = xmlText(r.language_note);

    // Notes (ISAD(G) order). One column per note type, so some fields share one.
    // The reader takes any n_<type> whose type is a v4.2.1 note type (notes_handler.rb), not only the template's columns.
    // Not in the template, but read: accruals, altformavail, appraisal, bibliography, fileplan, legalstatus,
    // materialspec, originalsloc, otherfindaid, phystech.
    const note = (type: string, text: string | null | undefined, label?: string) => {
      if (!text?.trim()) return;
      notes[type] = notes[type]
        ? { ...notes[type], merged: true, text: `${notes[type].text}\n\n${label ? `${label}: ` : ""}${text}` }
        : { text, label };
    };
    note("bioghist", r.admin_history);
    note("custodhist", r.custodial_history);
    note("acqinfo", r.acquisition_source);
    note("scopecontent", r.scope_content);
    note("appraisal", r.appraisal);
    note("accruals", r.accruals);
    note("arrangement", r.arrangement);
    note("accessrestrict", r.access_conditions);
    note("userestrict", r.reproduction_conditions);
    note("abstract", r.abstract);
    note("dimensions", r.dimensions);
    note("physfacet", r.physical_facet);
    note("materialspec", r.material_specifics);
    note("legalstatus", r.legal_status);
    note("prefercite", r.preferred_citation);
    note("separatedmaterial", r.separated_material);
    note("fileplan", r.file_plan);
    note("physloc", r.location);
    note("phystech", r.physical_characteristics);
    note("otherfindaid", r.finding_aids);
    note("originalsloc", r.originals_location);
    note("altformavail", r.copies_location);
    note("relatedmaterial", r.related_materials);
    note("bibliography", r.publication_note);
    // The template has no column for the list notes. The bibliography goes into the n_bibliography column that the
    // publication note already uses (the reader accepts the type), one reference per line; the index has no column.
    note("bibliography", r.bibliography);
    if (r.index?.trim()) indexLost++;
    // 3.2.1 as written: a General note labelled 作成者 (what scripts/import-aspace.mjs reads back).
    if (r.creator_note && !r.notes) note("odd", r.creator_note, "作成者");
    else {
      note("odd", r.notes);
      if (r.creator_note) {
        note("odd", r.creator_note, "作成者");
        creatorNotesMerged++;
      }
    }
    // 3.7.1-3.7.3: archival objects have no description-control fields; all go to processing information.
    note("processinfo", r.archivist_note);
    note("processinfo", r.rules_conventions, "Rules or conventions");
    note("processinfo", r.description_dates, "Date(s) of description");
    for (const [type, n] of Object.entries(notes)) {
      c[`n_${type}`] = xmlText(n.text);
      if (n.label && !n.merged) c[`l_${type}`] = n.label;
    }

    // Agents: one slot per link, by agent kind. Roles beyond creator/subject/source are written as creator.
    const used = { people: 0, families: 0, corporate_entities: 0 };
    let over = false;
    for (const l of data.recordAgents.filter((x) => x.record_id === r.id)) {
      const a = agents.get(l.agent_id);
      if (!a) continue;
      const t = AGENT_TYPE[a.kind] ?? "people";
      const n = ++used[t];
      c[`${t}_agent_header_${n}`] = a.name;
      const role = l.role === "creator" || l.role === "subject" || l.role === "source" ? l.role : "creator";
      if (role !== l.role) otherRoles++;
      c[`${t}_agent_role_${n}`] = role;
      if (n > TEMPLATE_SLOTS[t]) {
        overflow.agentLinks++;
        over = true;
      }
      slots[t] = Math.max(slots[t], n);
    }
    // Subjects, then the place as a geographic subject (coordinates have no column).
    const subs: { term: string; type: string; source: string }[] = data.recordSubjects
      .filter((x) => x.record_id === r.id)
      .map((x) => subjects.get(x.subject_id))
      .filter((s): s is Subject => !!s)
      .map((s) => ({ term: s.term, type: "topical", source: s.scheme?.trim() || "local" }));
    if (r.place) subs.push({ term: r.place, type: "geographic", source: "local" });
    if (r.latitude != null) coordinatesLost++;
    subs.forEach((s, i) => {
      const n = i + 1;
      if (n > SUBJECT_MAX) return void overflow.droppedSubjects++;
      if (n > TEMPLATE_SLOTS.subject) {
        overflow.subjectLinks++;
        over = true;
      }
      c[`subject_${n}_term`] = s.term;
      c[`subject_${n}_type`] = s.type;
      c[`subject_${n}_source`] = s.source;
      slots.subject = Math.max(slots.subject, Math.min(n, SUBJECT_MAX));
    });
    if (over) overflow.records++;
    cells.push(c);
  }

  // Header: fixed columns, then slots as far as any row needs them, then the note columns in use.
  const header = ["collection_id", "ead", "res_uri", "title", "unit_id", "hierarchy", "level", "publish"];
  for (let i = 1; i <= langSlots; i++) header.push(...(i === 1 ? ["l_lang", "n_langmaterial"] : [`l_lang_${i}`]));
  for (let n = 1; n <= dateSlots; n++) header.push(...DATE_COLUMNS.map((code) => nth(code, n)));
  for (let n = 1; n <= extentSlots; n++) header.push(...EXTENT_COLUMNS.map((code) => nth(code, n)));
  for (const t of ["people", "families", "corporate_entities"] as const) {
    for (let n = 1; n <= slots[t]; n++) header.push(`${t}_agent_header_${n}`, `${t}_agent_role_${n}`);
  }
  for (let n = 1; n <= slots.subject; n++) header.push(`subject_${n}_term`, `subject_${n}_type`, `subject_${n}_source`);
  const noteCols = [...new Set(cells.flatMap((c) => Object.keys(c).filter((k) => /^[nl]_/.test(k) && k !== "n_langmaterial")))];
  const NOTE_ORDER = ["abstract", "dimensions", "physfacet", "materialspec", "legalstatus", "prefercite", "separatedmaterial", "fileplan", "physloc", "bioghist", "custodhist", "acqinfo", "scopecontent", "appraisal", "accruals", "arrangement", "accessrestrict",
    "userestrict", "physdesc", "phystech", "otherfindaid", "originalsloc", "altformavail", "relatedmaterial", "bibliography", "odd", "processinfo"];
  for (const t of NOTE_ORDER) for (const p of ["n_", "l_"]) if (noteCols.includes(p + t)) header.push(p + t);

  const MARKER = "ArchivesSpace field code (please don't edit this row)";
  const out = [
    [MARKER, ...header],
    ["Field name", ...header.map(humanLabel)],
    ...cells.map((c) => ["", ...header.map((h) => c[h] ?? "")]),
  ];

  problems.push(`the collection's own record (${root.identifier ?? root.title}) is not a row: the spreadsheet only adds archival objects under the resource, which must already exist in ArchivesSpace`);
  if (overflow.records) {
    problems.push(`${overflow.records} rows have more agents or subjects than the template's slots (people 5, families 2, corporate 3, subjects 2): ` +
      `${overflow.agentLinks} agent and ${overflow.subjectLinks} subject links went into extra slot columns, which the v4.2.1 reader also reads`);
  }
  if (overflow.droppedSubjects) problems.push(`${overflow.droppedSubjects} subject links beyond the 10 the reader accepts per row were left out`);
  if (otherRoles) problems.push(`${otherRoles} agent links with a site-specific role were written with role "creator"`);
  if (creatorNotesMerged) problems.push(`${creatorNotesMerged} rows have both creator_note and notes: both went into the one General note (n_odd)`);
  if (indexLost) problems.push(`${indexLost} rows have an index, which the spreadsheet cannot carry (the template has no index column; ArchivesSpace index entries need the interface or the EAD import)`);
  if (coordinatesLost) problems.push(`${coordinatesLost} rows have latitude/longitude, which the spreadsheet cannot carry (the place is written as a geographic subject)`);
  if (dateTextApart) problems.push(`${dateTextApart} rows have several date ranges but a date text that does not split into as many parts at ";": the text was written as a date of its own, before the ranges`);
  if (manyDates) problems.push(`${manyDates} rows have more than the template's ${TEMPLATE_GROUPS} dates; the others went into extra columns (begin_3 ...), which the v4.2.1 reader also reads`);
  if (manyExtents) problems.push(`${manyExtents} rows have more than the template's ${TEMPLATE_GROUPS} extents; the others went into extra columns (number_3 ...), which the v4.2.1 reader also reads`);
  if (newExtentTypes.size) {
    const types = [...newExtentTypes].sort((a, b) => b[1] - a[1]);
    const more = types.length - EXTENT_TYPES_SHOWN;
    problems.push(`${types.length} extent types are not in the default list of ArchivesSpace v4.2.1: ` +
      `${types.slice(0, EXTENT_TYPES_SHOWN).map(([t, n]) => `${t} (${n})`).join(", ")}${more > 0 ? ` and ${more} more (see the extent_type columns)` : ""}. ` +
      `Add them to the controlled value list "Extent Extent Type" before the import, unless your list has them or shows them as a label: ` +
      `extents of an unknown type are left out, and only the job log says so`);
  }
  if (extentAsNote) problems.push(`${extentAsNote} extents are not "<number> <type>" and were written as a Physical Description note`);
  return { csv: stringifyCsv(out), rows: cells.length, problems, overflow };
}

/** Second header row, as in the template (informational only; the reader ignores it). */
function humanLabel(code: string): string {
  const fixed: Record<string, string> = {
    collection_id: "Resource Identifier", ead: "EAD ID", res_uri: "Resource URI", title: "Title", unit_id: "Component Unique Identifier",
    hierarchy: "Hierarchical Relationship", level: "Description Level", publish: "Publish?", l_lang: "Language", n_langmaterial: "Language Note",
    dates_label: "Date Label", begin: "Date Begin", end: "Date End", date_type: "Date Type", expression: "Date expression",
    portion: "Extent portion", number: "Extent number", extent_type: "Extent type",
  };
  if (fixed[code]) return fixed[code];
  const group = /^(.+)_(\d+)$/.exec(code);
  if (group && (DATE_COLUMNS.includes(group[1]) || EXTENT_COLUMNS.includes(group[1]))) return `${fixed[group[1]]} (${group[2]})`;
  let m = /^(people|families|corporate_entities)_agent_(header|role)_(\d+)$/.exec(code);
  if (m) return `${{ people: "Agent", families: "Family Agent", corporate_entities: "Corporate Agent" }[m[1]]}(${m[3]}) ${m[2] === "header" ? "header string" : "Role"}`;
  m = /^subject_(\d+)_(term|type|source)$/.exec(code);
  if (m) return `Subject (${m[1]}) ${m[2][0].toUpperCase()}${m[2].slice(1)}`;
  m = /^l_lang_(\d+)$/.exec(code);
  if (m) return `Language (${m[1]})`;
  m = /^([nl])_(.+)$/.exec(code);
  if (m) return `${m[1] === "l" ? "Label " : ""}${m[2]}`;
  return code;
}
