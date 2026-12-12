// MODS 3.8 export: one <mods> record for each described record that has digital objects, wrapped in a
// <modsCollection> (one file per collection, so that the number of files on the site stays small).
// ArchivesSpace writes MODS for a digital object (backend/app/exporters/serializers/mods.rb, models/mods.rb, main,
// read 2026-12-11); here the unit is a record of the description with its files. Differences, on purpose:
// dates are inside <originInfo> (ArchivesSpace puts them directly under <mods>, which the schema does not allow);
// access conditions use the type names of the MODS registry ("restriction on access", "use and reproduction");
// names carry a MARC relator code next to the text; the parent of the record is given as relatedItem type="host"
// (ArchivesSpace nests the children as type="constituent"); and the version is 3.8, not 3.4.
// Pure function, like toEad3.

import type { Agent, AgentRole, ArchivalRecord, Subject } from "./model.ts";
import { extentList } from "./model.ts";
import { escapeXml, iso639b } from "./ead3.ts";

/** A digital object that is public, with an absolute address. */
export interface ExportFile {
  title: string | null;
  mime: string | null;
  size: number | null;
  url: string;
}

/** A record of the description with everything the MODS and METS writers need. */
export interface DescribedRecord {
  record: ArchivalRecord;
  agents: { role: AgentRole; agent: Agent }[];
  subjects: Subject[];
  files: ExportFile[];
  /** Absolute address of the record's page. */
  url: string;
  /** The record above it, if any. */
  parent?: { title: string; identifier: string | null; url: string } | null;
}

export interface ModsContext {
  /** Who made the description (recordContentSource). */
  agencyName: string;
  /** Who holds the material (physicalLocation); the agency when absent. */
  repositoryName?: string | null;
}

export interface ModsCollectionInput extends ModsContext {
  records: DescribedRecord[];
}

type Attrs = Record<string, string | null | undefined>;
const attrs = (a: Attrs) =>
  Object.entries(a).filter(([, v]) => v).map(([k, v]) => ` ${k}="${escapeXml(v!)}"`).join("");
/** One element with text; nothing when the text is empty. Text is passed on as written, trimmed. */
export const textEl = (ind: string, name: string, a: Attrs, text: string | null | undefined) => {
  const t = (text ?? "").trim();
  return t ? `${ind}<${name}${attrs(a)}>${escapeXml(t)}</${name}>\n` : "";
};

/** MARC relator codes of the roles the model knows. A role a site defines has no code. */
const RELATOR: Record<string, { text: string; code: string }> = {
  creator: { text: "creator", code: "cre" },
  source: { text: "former owner", code: "fmo" },
};
const W3CDTF = /^\d{4}(-\d{2}(-\d{2})?)?$/;
/** MODS typeOfResource of a set of files: one value when they agree, "mixed material" when they do not. */
export function typeOfResource(files: ExportFile[]): string | null {
  const kinds = new Set(files.map((f) => {
    const m = (f.mime ?? "").toLowerCase() || (/\.(jpe?g|png|gif|webp|avif|tiff?)(\?|#|$)/i.test(f.url) ? "image/" : /\.pdf(\?|#|$)/i.test(f.url) ? "text/" : "");
    return m.startsWith("image/") ? "still image" : m.startsWith("audio/") ? "sound recording" : m.startsWith("video/") ? "moving image"
      : m.startsWith("text/") || m === "application/pdf" ? "text" : "mixed material";
  }));
  return kinds.size === 1 ? [...kinds][0] : kinds.size > 1 ? "mixed material" : null;
}

function names(d: DescribedRecord, ind: string): string {
  const i = ind + "  ";
  const one = (a: Agent, role: string | null, at: string) => {
    const type = a.kind === "corporate" ? "corporate" : a.kind === "family" ? "family" : "personal";
    const r = role ? RELATOR[role] ?? { text: role, code: "" } : null;
    return `${at}<name${attrs({ type, valueURI: a.authority_uri })}>\n` +
      textEl(at + "  ", "namePart", {}, a.name) +
      (a.kind === "corporate" ? "" : textEl(at + "  ", "namePart", { type: "date" }, a.dates)) +
      (r
        ? `${at}  <role>\n` +
          textEl(at + "    ", "roleTerm", { type: "text", authority: r.code ? "marcrelator" : null }, r.text) +
          textEl(at + "    ", "roleTerm", { type: "code", authority: "marcrelator" }, r.code) +
          `${at}  </role>\n`
        : "") +
      `${at}</name>\n`;
  };
  let out = "";
  for (const { role, agent } of d.agents) {
    if (role === "subject") out += `${ind}<subject>\n${one(agent, null, i)}${ind}</subject>\n`;
    else out += one(agent, role, ind);
  }
  if (d.record.creator_note) {
    out += `${ind}<name>\n${textEl(i, "namePart", {}, d.record.creator_note)}${i}<role>\n` +
      textEl(i + "  ", "roleTerm", { type: "text", authority: "marcrelator" }, "creator") +
      textEl(i + "  ", "roleTerm", { type: "code", authority: "marcrelator" }, "cre") + `${i}</role>\n${ind}</name>\n`;
  }
  return out;
}

function dates(r: ArchivalRecord, ind: string): string {
  const i = ind + "  ";
  const ranges = r.dates ?? (r.date_begin || r.date_end ? [{ begin: r.date_begin, end: r.date_end }] : []);
  const enc = (v: string | null) => (v && W3CDTF.test(v) ? "w3cdtf" : null);
  // The expression is left out when it only repeats the normalised date (a text such as "1868-06/1868-12").
  const [{ begin: b0, end: e0 } = { begin: null, end: null }] = ranges;
  const repeats = ranges.length === 1 && [b0, e0, `${b0}/${e0}`].includes(r.date_expression ?? "");
  const shown = repeats ? null : r.date_expression;
  let body = textEl(i, "dateCreated", {}, shown);
  let key = !shown; // one keyDate in the record: the expression, if there is one, is the displayed date
  for (const { begin, end } of ranges) {
    const one = (v: string | null, point: string | null) => {
      const el = textEl(i, "dateCreated", { encoding: enc(v), keyDate: key && enc(v) ? "yes" : null, point }, v);
      if (el && enc(v)) key = false;
      return el;
    };
    body += begin && end && begin !== end ? one(begin, "start") + one(end, "end") : one(begin ?? end, null);
  }
  return body ? `${ind}<originInfo>\n${body}${ind}</originInfo>\n` : "";
}

/** Notes in order: [ISAD(G) field, MODS element, attributes]. Fields with a type of the MODS note registry get it. */
const NOTES: [keyof ArchivalRecord, string, Attrs][] = [
  ["notes", "note", {}],
  ["preferred_citation", "note", { type: "preferred citation" }],
  ["admin_history", "note", { type: "biographical/historical" }],
  ["custodial_history", "note", { type: "ownership" }],
  ["acquisition_source", "note", { type: "acquisition" }],
  ["arrangement", "note", { displayLabel: "Arrangement" }],
  ["appraisal", "note", { displayLabel: "Appraisal" }],
  ["accruals", "note", { displayLabel: "Accruals" }],
  ["finding_aids", "note", { displayLabel: "Finding aids" }],
  ["originals_location", "note", { type: "original version" }],
  ["copies_location", "note", { type: "additional physical form" }],
  ["related_materials", "note", { displayLabel: "Related units of description" }],
  ["publication_note", "note", { type: "publications" }],
  ["language_note", "note", { type: "language" }],
  ["access_conditions", "accessCondition", { type: "restriction on access" }],
  ["reproduction_conditions", "accessCondition", { type: "use and reproduction" }],
];

/** The inside of one <mods> element. */
export function modsBody(d: DescribedRecord, ctx: ModsContext, ind: string): string {
  const r = d.record;
  const i = ind + "  ";
  let out = `${ind}<titleInfo>\n${textEl(i, "title", {}, r.title)}${ind}</titleInfo>\n`;
  out += names(d, ind);
  const type = typeOfResource(d.files);
  out += textEl(ind, "typeOfResource", { collection: r.level === "fonds" || r.level === "collection" ? "yes" : null }, type);
  out += dates(r, ind);
  const langs = (r.language ?? "").split(";").map((c) => iso639b(c.trim())).filter((c) => /^[a-z]{3}$/.test(c));
  for (const c of new Set(langs)) out += `${ind}<language>\n${textEl(i, "languageTerm", { type: "code", authority: "iso639-2b" }, c)}${ind}</language>\n`;

  const mimes = [...new Set(d.files.map((f) => f.mime).filter(Boolean))] as string[];
  const phys = mimes.map((m) => textEl(i, "internetMediaType", {}, m)).join("") +
    extentList(r.extent).map((x) => textEl(i, "extent", {}, x)).join("") +
    textEl(i, "note", { displayLabel: "Physical characteristics" }, r.physical_characteristics);
  if (phys) out += `${ind}<physicalDescription>\n${phys}${ind}</physicalDescription>\n`;

  out += textEl(ind, "abstract", {}, r.scope_content);
  for (const [field, el, a] of NOTES) out += textEl(ind, el, a, r[field] as string | null | undefined);

  for (const s of d.subjects) {
    out += `${ind}<subject${attrs({ authority: s.scheme?.trim().toLowerCase(), valueURI: s.authority_uri })}>\n${textEl(i, "topic", {}, s.term)}${ind}</subject>\n`;
  }
  if (r.place) {
    const coords = r.latitude != null && r.longitude != null ? `${i}<cartographics>\n${textEl(i + "  ", "coordinates", {}, `${r.latitude}, ${r.longitude}`)}${i}</cartographics>\n` : "";
    out += `${ind}<subject>\n${textEl(i, "geographic", {}, r.place)}${coords}${ind}</subject>\n`;
  }

  const host = d.parent;
  if (host) {
    out += `${ind}<relatedItem type="host">\n${ind}  <titleInfo>\n${textEl(i + "  ", "title", {}, host.title)}${ind}  </titleInfo>\n` +
      textEl(i, "identifier", { type: "local" }, host.identifier) +
      `${i}<location>\n${textEl(i + "  ", "url", {}, host.url)}${i}</location>\n${ind}</relatedItem>\n`;
  }
  out += textEl(ind, "identifier", { type: "local" }, r.identifier);

  const where = ctx.repositoryName ?? ctx.agencyName;
  out += `${ind}<location>\n${textEl(i, "physicalLocation", {}, where)}${textEl(i, "url", { usage: "primary display" }, d.url)}` +
    d.files.map((f) => textEl(i, "url", { access: "raw object", displayLabel: f.title }, f.url)).join("") + `${ind}</location>\n`;

  const info = textEl(i, "recordContentSource", {}, ctx.agencyName) + textEl(i, "descriptionStandard", {}, r.rules_conventions) +
    textEl(i, "recordInfoNote", { displayLabel: "Archivist's note" }, r.archivist_note) +
    textEl(i, "recordInfoNote", { displayLabel: "Dates of descriptions" }, r.description_dates) +
    textEl(i, "recordIdentifier", { source: ctx.agencyName }, `r${r.id}`);
  out += `${ind}<recordInfo>\n${info}${ind}</recordInfo>\n`;
  return out;
}

const MODS_HEAD =
  `<?xml version="1.0" encoding="UTF-8"?>\n<modsCollection xmlns="http://www.loc.gov/mods/v3" xmlns:xlink="http://www.w3.org/1999/xlink" ` +
  `xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://www.loc.gov/mods/v3 http://www.loc.gov/standards/mods/v3/mods-3-8.xsd">\n`;

/**
 * Most bytes of one file. Cloudflare Workers Assets takes 25 MiB (26,214,400 bytes) a file; the margin is for the
 * structure above the records in a METS file, and for text that is longer than the estimate.
 */
export const MAX_EXPORT_BYTES = 20_000_000;
/** Length in UTF-8 bytes (the core package has no Buffer or TextEncoder type). */
export function byteLength(s: string): number {
  let n = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    n += c < 0x80 ? 1 : c < 0x800 ? 2 : c >= 0xd800 && c < 0xdc00 ? (i++, 4) : 3;
  }
  return n;
}

/** Cut a list in runs whose sizes add up to at most `max`; a single item above `max` is a run of its own. */
export function chunkBySize<T>(items: T[], size: (t: T) => number, max: number): T[][] {
  const out: T[][] = [];
  let run: T[] = [];
  let n = 0;
  for (const t of items) {
    const k = size(t);
    if (run.length && n + k > max) { out.push(run); run = []; n = 0; }
    run.push(t);
    n += k;
  }
  if (run.length) out.push(run);
  return out;
}

const modsRecord = (d: DescribedRecord, ctx: ModsContext) =>
  `  <mods version="3.8" ID="r${d.record.id}">\n${modsBody(d, ctx, "    ")}  </mods>\n`;

/** The whole file: a <modsCollection> with one <mods> for each record. */
export function toModsCollection(input: ModsCollectionInput): string {
  return MODS_HEAD + input.records.map((d) => modsRecord(d, input)).join("") + `</modsCollection>\n`;
}

/** The same, in several files when one would be larger than `maxBytes`. Always at least one file. */
export function toModsCollections(input: ModsCollectionInput, maxBytes = MAX_EXPORT_BYTES): string[] {
  const parts = input.records.map((d) => modsRecord(d, input));
  const groups = chunkBySize(parts, byteLength, maxBytes);
  return (groups.length ? groups : [[]]).map((g) => MODS_HEAD + g.join("") + `</modsCollection>\n`);
}
