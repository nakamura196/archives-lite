// records.csv (+ agents.csv, subjects.csv, files.csv, site.yml) -> export.json.
// Pure: no file or network access. The caller (scripts/build-from-csv.mjs) reads the files,
// copies local images, and fills in image sizes afterwards.

import { LEVELS, type Agent, type ArchivalRecord, type Level, type Subject } from "../model.ts";
import { LEVEL_LABELS, AGENT_KIND_LABELS } from "../labels.ts";
import { normaliseDatePart, parseDateRange, type DateRange } from "../dates.ts";
import { foldKanji } from "../kanji-variants.ts";
import type { Table } from "./text.ts";
import { BUILTIN_ROLES, type SiteConfig } from "./site.ts";
import {
  AGENT_COLUMNS, ATOM_ALIASES, ATOM_IGNORED_COLUMNS, ATOM_PIPE_COLUMNS, COLUMN_ALIASES, FILE_COLUMNS, MERGEABLE_COLUMNS,
  MULTI_SEPARATOR, NAME_OPTIONAL_COLUMNS, RECORD_FIELD_COLUMNS, RECORD_OPTIONAL_COLUMNS, RECORD_TAIL_COLUMNS, SUBJECT_COLUMNS,
  type ExportDigitalObject, type PublicExport,
} from "./format.ts";
import { INTERNAL_FIELDS, ISAD_EXTRA_FIELDS, LIST_NOTE_FIELDS, NOTE_EXTRA_FIELDS } from "../model.ts";
import { indexLinesWithoutTerm } from "../notes-list.ts";
import { buildShelfReport, shelfWarnings, shelfKey } from "./locations.ts";

export interface CsvInput {
  records: Table;
  agents?: Table | null;
  subjects?: Table | null;
  files?: Table | null;
  /** locations.csv and container_sizes.csv (csv/locations.ts): used for warnings, and for the shelf labels when publish_locations is set. */
  locations?: Table | null;
  containerSizes?: Table | null;
  site: SiteConfig;
}

/** Numbers given to CSV ids in earlier builds, so that page URLs (/records/<n>/) stay the same. */
export interface IdMap {
  records: Record<string, number>;
  agents: Record<string, number>;
  subjects: Record<string, number>;
}

export interface ConvertOptions {
  idMap?: IdMap | null;
  /** Prefix of r2_key for local images (served at /files/<r2_key>). Default "images/". */
  localKeyPrefix?: string;
  /** exportedAt and the records' created_at / updated_at. Default: now. */
  now?: string;
}

/** A local image to copy: from `path` (relative to the images folder) to /files/<key>. */
export interface LocalFile {
  key: string;
  path: string;
  object: ExportDigitalObject;
}

export interface ConvertResult {
  data: PublicExport;
  errors: string[];
  warnings: string[];
  idMap: IdMap;
  localFiles: LocalFile[];
  /** Indexes (into each table's rows) of the rows that went into the export: for the download copies. */
  publicRows: { records: number[]; agents: number[]; subjects: number[]; files: number[] };
}

// "published" / "draft": AtoM's publicationStatus.
const TRUE = ["", "1", "true", "yes", "y", "公開", "○", "published"];
const FALSE = ["0", "false", "no", "n", "非公開", "×", "draft"];
const SCIENTIFIC = /^[+-]?\d+(\.\d+)?e[+-]?\d+$/i;
const IMAGE_MIME: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", gif: "image/gif", webp: "image/webp", tif: "image/tiff", tiff: "image/tiff", pdf: "application/pdf" };

export const mimeFromName = (name: string): string | null => {
  const m = name.toLowerCase().replace(/[?#].*$/, "").match(/\.([a-z0-9]+)$/);
  return (m && IMAGE_MIME[m[1]]) || null;
};
const split = (v: string) => v.split(MULTI_SEPARATOR).map((s) => s.trim()).filter(Boolean);
const orNull = (v: string) => (v.trim() === "" ? null : v.trim());
/** Multi-line text keeps its line breaks; only the ends are trimmed. CRLF from Excel becomes LF. */
const text = (v: string) => orNull(v.replace(/\r\n?/g, "\n"));

/** Give each key a number: kept from `prev`, else the key itself when it is a free positive integer, else the next free number. */
export function assignIds(keys: string[], prev: Record<string, number> = {}): Record<string, number> {
  const out: Record<string, number> = {};
  const used = new Set<number>(Object.values(prev));
  for (const k of keys) if (prev[k] !== undefined) out[k] = prev[k];
  for (const k of keys) {
    if (out[k] !== undefined || !/^[1-9]\d{0,8}$/.test(k)) continue;
    const n = Number(k);
    if (!used.has(n)) {
      out[k] = n;
      used.add(n);
    }
  }
  let next = Math.max(0, ...used);
  for (const k of keys) if (out[k] === undefined) {
    out[k] = ++next;
    used.add(next);
  }
  // Keep earlier entries for keys not present now (a row removed for a while gets its number back).
  return { ...prev, ...out };
}

/** `{ sort_name }` when the cell has a value, else nothing (so agents without one look as before). */
const sortName = (v: string): { sort_name?: string } => (v.trim() ? { sort_name: v.trim() } : {});

/** Normalise a date bound. Excel's "1926/4/1" is accepted with a warning. */
function readDate(raw: string, warn: (m: string) => void): string | null | undefined {
  const s = raw.trim();
  if (!s) return null;
  const excel = s.match(/^(\d{4})\/(\d{1,2})(?:\/(\d{1,2}))?$/);
  if (excel) {
    const [, y, m, d] = excel;
    const iso = `${y}-${m.padStart(2, "0")}${d ? "-" + d.padStart(2, "0") : ""}`;
    warn(`"${s}" read as ${iso} (Excel may have reformatted the date; write it as text, e.g. ${iso})`);
    return normaliseDatePart(iso) ?? undefined;
  }
  if (/^\d{5}(\.\d+)?$/.test(s)) {
    warn(`"${s}" looks like an Excel date number; format the column as text and type the date as YYYY-MM-DD`);
    return undefined;
  }
  if (!/^\d{4}(-\d{2}(-\d{2})?)?$|^\d{8}$/.test(s)) return undefined;
  return normaliseDatePart(s) ?? undefined;
}

function readLevel(raw: string): Level | null {
  const s = raw.trim().toLowerCase();
  if ((LEVELS as readonly string[]).includes(s)) return s as Level;
  for (const [k, v] of Object.entries(LEVEL_LABELS)) if (v.ja === raw.trim() || v.en.toLowerCase() === s) return k as Level;
  return null;
}

function readKind(raw: string): Agent["kind"] | null {
  const s = raw.trim().toLowerCase();
  if (s === "person" || s === "corporate" || s === "family") return s;
  for (const [k, v] of Object.entries(AGENT_KIND_LABELS)) if (v.ja === raw.trim() || v.en.toLowerCase() === s) return k as Agent["kind"];
  return null;
}

/** A header checked against the allowed columns: canonical name -> the column(s) it is read from. */
interface Columns {
  has(name: string): boolean;
  /** The cell of a canonical column ("" when the column is absent); two merged AtoM columns are joined. */
  get(row: string[], name: string): string;
}

// Headers are lower-cased by toTable, so the AtoM names (camelCase) are looked up in lower case.
const lc = <T,>(m: Record<string, T>) => Object.fromEntries(Object.entries(m).map(([k, v]) => [k.toLowerCase(), v]));
const ATOM_ALIAS_LC: Record<string, string> = lc(ATOM_ALIASES);
const ATOM_PIPE_LC = new Set([...ATOM_PIPE_COLUMNS].map((x) => x.toLowerCase()));
const ATOM_IGNORED_LC = new Set([...ATOM_IGNORED_COLUMNS].map((x) => x.toLowerCase()));

/** How a value of an AtoM column is read: "|" lists become ";" lists, events keep the first one, NULL is empty. */
function atomValue(header: string, v: string): string {
  if (v.trim() === "NULL") return "";
  // AtoM writes an unknown month or day as 00 ("2016-00-00").
  if (header === "eventstartdates" || header === "eventenddates") v = v.split("|")[0].trim().replace(/(-00)+$/, "");
  if (!ATOM_PIPE_LC.has(header) || !v.includes("|")) return v;
  if (header.startsWith("event") && header !== "eventactors") return v.split("|")[0];
  if (header === "generalnote" || header === "publicationnote" || header === "archivistnote") return v.split("|").map((x) => x.trim()).join("\n\n");
  if (header === "placeaccesspoints" || header === "physicalobjectlocation") return v.split("|").map((x) => x.trim()).join("; ");
  return v.split("|").join(MULTI_SEPARATOR);
}

/** Check a table's header: known columns only, no duplicates; returns a reader by canonical name. */
function columns(
  t: Table, allowed: readonly string[], required: readonly string[], errors: string[], hint = "", warnings: string[] | null = null,
): Columns {
  const idx = new Map<string, number[]>();
  const fromAtom = new Map<number, string>();
  const ignored: string[] = [];
  t.header.forEach((h, i) => {
    if (!h) return; // an empty header cell (Excel leaves one after the last column)
    if (warnings && ATOM_IGNORED_LC.has(h)) return void ignored.push(h);
    const atom = warnings ? ATOM_ALIAS_LC[h] : undefined;
    const name = atom ?? COLUMN_ALIASES[h] ?? h;
    if (atom || (warnings && ATOM_PIPE_LC.has(h))) fromAtom.set(i, h);
    if (!allowed.includes(name)) errors.push(`${t.name}: unknown column "${h}"${hint}`);
    else if (idx.has(name)) {
      const all = [...idx.get(name)!.map((j) => t.header[j]), h];
      if (MERGEABLE_COLUMNS.has(name) && all.every((x) => ATOM_ALIAS_LC[x]) && new Set(all).size === all.length) idx.get(name)!.push(i);
      else errors.push(`${t.name}: column "${name}" appears twice`);
    } else idx.set(name, [i]);
  });
  if (ignored.length && warnings) warnings.push(`${t.name}: AtoM columns ignored (no place in archives-lite): ${ignored.join(", ")}`);
  for (const r of required) if (!idx.has(r)) errors.push(`${t.name}: required column "${r}" is missing`);
  const joiner = (name: string) => (name === "image" ? MULTI_SEPARATOR : "\n\n");
  return {
    has: (name) => idx.has(name),
    get: (row, name) => {
      const list = idx.get(name);
      if (!list) return "";
      const vals = list.map((i) => (fromAtom.has(i) ? atomValue(fromAtom.get(i)!, row[i] ?? "") : row[i] ?? ""));
      return vals.length === 1 ? vals[0] : vals.filter((v) => v.trim()).join(joiner(name));
    },
  };
}

/** Spreadsheet row number of data row i. */
const rowNo = (t: Table, i: number) => t.rowNumbers?.[i] ?? i + 2;

/** Key for spotting the same name written two ways: width, case, old kanji forms, spaces and punctuation are ignored. */
export const duplicateKey = (s: string) => foldKanji(s.normalize("NFKC").toLowerCase()).replace(/[\s\p{P}]/gu, "");

/**
 * Groups entries whose labels share a duplicateKey. Entries whose `extra` (agent dates, subject scheme) are both
 * set and differ are taken as different, so "Smith, John (1800-1850)" and "Smith, John (1900-1950)" are not reported.
 */
export function likelyDuplicates(items: { label: string; extra: string | null; at: string }[], kind: string, hint: string): string[] {
  const groups = new Map<string, typeof items>();
  for (const it of items) {
    const k = duplicateKey(it.label);
    if (!k) continue;
    const g = groups.get(k);
    if (g) g.push(it);
    else groups.set(k, [it]);
  }
  const out: string[] = [];
  for (const g of groups.values()) {
    if (g.length < 2) continue;
    const extras = new Set(g.map((x) => x.extra?.trim()).filter(Boolean));
    if (extras.size > 1) continue;
    out.push(`${kind}: these may be the same: ${g.map((x) => `"${x.label}" (${x.at})`).join(", ")}; merge them, or ${hint}`);
  }
  return out;
}

export function csvToExport(input: CsvInput, opts: ConvertOptions = {}): ConvertResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const now = opts.now ?? new Date().toISOString().replace(/\.\d+Z$/, "Z");
  const prefix = opts.localKeyPrefix ?? "images/";
  const { site } = input;
  const roleColumns = [...BUILTIN_ROLES, ...Object.keys(input.site.roles)];

  // ---- records.csv: columns
  const rt = input.records;
  const rc = columns(
    rt,
    [...RECORD_FIELD_COLUMNS, ...RECORD_OPTIONAL_COLUMNS, ...roleColumns, ...RECORD_TAIL_COLUMNS],
    ["id", "title"],
    errors,
    ` (an agent role column must be declared under "roles:" in site.yml)`,
    warnings,
  );
  const cell = (row: string[], name: string) => rc.get(row, name);
  const at = (i: number, row: string[], col: string) => `${rt.name} row ${rowNo(rt, i)}${cell(row, "id").trim() ? ` (id "${cell(row, "id").trim()}")` : ""}, column ${col}`;
  const hasCols = errors.length === 0;

  const withheld: Record<(typeof INTERNAL_FIELDS)[number], number> = { container_barcode: 0, location: 0 };

  // ---- ids, parents, cycles
  const keyRow = new Map<string, number>();
  if (hasCols) rt.rows.forEach((row, i) => {
    const id = cell(row, "id").trim();
    if (!id) return errors.push(`${at(i, row, "id")}: empty`);
    if (SCIENTIFIC.test(id)) warnings.push(`${at(i, row, "id")}: "${id}" looks like a number Excel turned into scientific notation; format the column as text and retype it`);
    if (keyRow.has(id)) errors.push(`${at(i, row, "id")}: same id as row ${rowNo(rt, keyRow.get(id)!)}`);
    else keyRow.set(id, i);
  });
  const parentKey = (row: string[]) => cell(row, "parent_id").trim() || null;
  if (hasCols) rt.rows.forEach((row, i) => {
    const p = parentKey(row);
    if (p && SCIENTIFIC.test(p)) warnings.push(`${at(i, row, "parent_id")}: "${p}" looks like scientific notation from Excel`);
    if (p && !keyRow.has(p)) errors.push(`${at(i, row, "parent_id")}: no row has id "${p}"`);
  });
  // A cycle: following parent_id from a row comes back to a row already on the path.
  const inCycle = new Set<string>();
  if (hasCols) for (const [key] of keyRow) {
    const path: string[] = [];
    let k: string | null = key;
    while (k && keyRow.has(k) && !inCycle.has(k)) {
      if (path.includes(k)) {
        const loop = path.slice(path.indexOf(k));
        if (!loop.some((x) => inCycle.has(x))) errors.push(`${rt.name}: parent_id makes a loop: ${[...loop, k].map((x) => `"${x}"`).join(" -> ")}`);
        loop.forEach((x) => inCycle.add(x));
        break;
      }
      path.push(k);
      k = parentKey(rt.rows[keyRow.get(k)!]);
    }
  }

  // ---- agents.csv / subjects.csv
  const agentRows: { key: string; row: number; agent: Omit<Agent, "id"> }[] = [];
  const agentByRef = new Map<string, number>(); // id or name -> index in agentRows
  if (input.agents) {
    const t = input.agents;
    const c = columns(t, [...AGENT_COLUMNS, ...NAME_OPTIONAL_COLUMNS], ["name"], errors);
    const g = (row: string[], n: string) => c.get(row, n);
    t.rows.forEach((row, i) => {
      const where = (col: string) => `${t.name} row ${rowNo(t, i)}, column ${col}`;
      const name = g(row, "name").trim();
      if (!name) return errors.push(`${where("name")}: empty`);
      const id = g(row, "id").trim();
      const kindRaw = g(row, "kind");
      const kind = kindRaw.trim() ? readKind(kindRaw) : site.agent_kind;
      if (!kind) errors.push(`${where("kind")}: "${kindRaw}" is not person, corporate or family`);
      const key = id || name;
      if (agentByRef.has(key) && agentRows[agentByRef.get(key)!].key === key) return errors.push(`${where(id ? "id" : "name")}: "${key}" appears twice; give each agent its own id`);
      agentRows.push({ key, row: i, agent: { kind: kind ?? "person", name, dates: orNull(g(row, "dates")), description: text(g(row, "description")), authority_uri: orNull(g(row, "authority_uri")), ...sortName(g(row, "sort_name")) } });
      if (id) agentByRef.set(id, agentRows.length - 1);
      if (!agentByRef.has(name)) agentByRef.set(name, agentRows.length - 1);
    });
  }
  const subjectRows: { key: string; row: number; subject: Omit<Subject, "id"> }[] = [];
  const subjectByRef = new Map<string, number>();
  if (input.subjects) {
    const t = input.subjects;
    const c = columns(t, [...SUBJECT_COLUMNS, ...NAME_OPTIONAL_COLUMNS], ["term"], errors);
    const g = (row: string[], n: string) => c.get(row, n);
    t.rows.forEach((row, i) => {
      const term = g(row, "term").trim();
      if (!term) return errors.push(`${t.name} row ${rowNo(t, i)}, column term: empty`);
      const id = g(row, "id").trim();
      const key = id || term;
      if (subjectByRef.has(key) && subjectRows[subjectByRef.get(key)!].key === key) return errors.push(`${t.name} row ${rowNo(t, i)}: "${key}" appears twice; give each subject its own id`);
      subjectRows.push({ key, row: i, subject: { term, scheme: orNull(g(row, "scheme")), authority_uri: orNull(g(row, "authority_uri")), ...sortName(g(row, "sort_name")) } });
      if (id) subjectByRef.set(id, subjectRows.length - 1);
      if (!subjectByRef.has(term)) subjectByRef.set(term, subjectRows.length - 1);
    });
  }

  // ---- record fields
  type Draft = { key: string; row: number; parent: string | null; fields: Omit<ArchivalRecord, "id" | "parent_id" | "root_id" | "position" | "repository_id">; links: { role: string; ref: string }[]; subjects: string[]; files: { kind: "image" | "iiif_info" | "iiif_manifest"; value: string; title: string | null; url: string | null; fileRow: number | null }[] };
  const drafts: Draft[] = [];
  if (hasCols) rt.rows.forEach((row, i) => {
    const key = cell(row, "id").trim();
    if (!key || keyRow.get(key) !== i) return;
    const lvRaw = cell(row, "level");
    const level = lvRaw.trim() ? readLevel(lvRaw) : null;
    if (lvRaw.trim() && !level) errors.push(`${at(i, row, "level")}: unknown level "${lvRaw.trim()}" (use one of ${LEVELS.join(", ")})`);
    if (!lvRaw.trim()) errors.push(`${at(i, row, "level")}: empty (use one of ${LEVELS.join(", ")})`);
    const title = text(cell(row, "title"));
    if (!title) errors.push(`${at(i, row, "title")}: empty`);
    const identifier = orNull(cell(row, "identifier"));
    if (identifier && SCIENTIFIC.test(identifier)) warnings.push(`${at(i, row, "identifier")}: "${identifier}" looks like scientific notation from Excel`);
    // Several date ranges: ";" in date_begin and date_end, the n-th begin paired with the n-th end. The record's
    // date_begin/date_end become the overall span (sorting, the year filter, the timeline); the ranges go to `dates`.
    const reversed = (r: DateRange) => !!(r.begin && r.end && r.begin.slice(0, r.end.length) > r.end);
    const bound = (col: "date_begin" | "date_end") => cell(row, col).split(MULTI_SEPARATOR).map((raw) => {
      const v = readDate(raw, (m) => warnings.push(`${at(i, row, col)}: ${m}`));
      if (v === undefined) errors.push(`${at(i, row, col)}: "${raw.trim()}" is not a date (use YYYY, YYYY-MM or YYYY-MM-DD)`);
      return v ?? null;
    });
    const begins = bound("date_begin"), ends = bound("date_end");
    let ranges: DateRange[] = [];
    if (begins.length > 1 || ends.length > 1) {
      if (ends.length > 1 && begins.length !== ends.length) errors.push(`${at(i, row, "date_end")}: ${ends.length} values but date_begin has ${begins.length}; give one end for each begin (or leave date_end empty)`);
      else ranges = begins.map((begin, k) => ({ begin, end: ends.length > 1 ? ends[k] : null }));
    } else ranges = [{ begin: begins[0], end: ends[0] }];
    const date_expression = orNull(cell(row, "date"));
    // Only ISO dates or intervals in "date" fill empty bounds; other text ("昭和初期") is left as display text.
    if (ranges.every((r) => !r.begin && !r.end) && date_expression && /^[\d\-/;\s]+$/.test(date_expression)) {
      const parsed = date_expression.split(MULTI_SEPARATOR).map((p) => p.trim()).filter(Boolean).map((p) => parseDateRange(p));
      // A reversed interval typed in "date" (e.g. 1868-10/1868-08) stays display text only: a warning, not an
      // error, since the cataloguer did not fill the bound columns and we should not guess which end is wrong.
      if (parsed.some(reversed)) warnings.push(`${at(i, row, "date")}: ${date_expression} ends before it begins; kept as text, no year range`);
      else ranges = parsed;
    }
    ranges.forEach((r) => { if (reversed(r)) errors.push(`${at(i, row, "date_end")}: ${r.end} is before date_begin ${r.begin}`); });
    ranges = ranges.filter((r) => r.begin || r.end);
    const dates: Pick<ArchivalRecord, "date_begin" | "date_end" | "dates"> = { date_begin: ranges[0]?.begin ?? null, date_end: ranges[0]?.end ?? null };
    if (ranges.length > 1) {
      const starts = ranges.map((r) => (r.begin ?? r.end)!).sort();
      const stops = ranges.map((r) => (r.end ?? r.begin)!).sort();
      Object.assign(dates, { date_begin: starts[0], date_end: stops[stops.length - 1], dates: ranges });
    }
    const pubRaw = cell(row, "published").trim().toLowerCase();
    let published: 0 | 1 = 1;
    if (FALSE.includes(pubRaw)) published = 0;
    else if (!TRUE.includes(pubRaw)) errors.push(`${at(i, row, "published")}: "${cell(row, "published").trim()}" is not 1/0, true/false or yes/no`);

    // Optional ISAD(G) fields and the place: set only when the cell has a value.
    const extra: Partial<ArchivalRecord> = {};
    for (const f of [...ISAD_EXTRA_FIELDS, ...NOTE_EXTRA_FIELDS, "container"] as const) {
      if (f === "language") continue;
      const v = text(cell(row, f));
      if (v) extra[f] = v;
    }
    // List notes: one entry per line (kept as written; notes-list.ts reads them). An index line with no term is an error.
    for (const f of LIST_NOTE_FIELDS) {
      const v = text(cell(row, f));
      if (v) extra[f] = v;
    }
    for (const l of indexLinesWithoutTerm(extra.index)) errors.push(`${at(i, row, "index")}: "${l}" has no term before "|" (write the term, then " | ", then the reference)`);
    // Internal fields: read, but left out of the export unless site.yml says publish_locations (default: no).
    for (const f of INTERNAL_FIELDS) {
      const v = text(cell(row, f));
      if (!v) continue;
      if (site.publish_locations) extra[f] = v;
      else withheld[f]++;
    }
    const langRaw = cell(row, "language").trim();
    if (langRaw) {
      const codes = langRaw.split(/[;|]/).map((x) => x.trim().toLowerCase()).filter(Boolean);
      const bad = codes.filter((x) => !/^[a-z]{2,3}$/.test(x));
      if (bad.length) errors.push(`${at(i, row, "language")}: ${bad.map((x) => `"${x}"`).join(", ")} is not an ISO 639 code (2 or 3 letters, e.g. ja, jpn, en); write other text in language_note`);
      else extra.language = [...new Set(codes)].join(MULTI_SEPARATOR);
    }
    const place = text(cell(row, "place"));
    if (place) extra.place = place;
    const coord = (col: "latitude" | "longitude", max: number): number | null => {
      const raw = cell(row, col).trim();
      if (!raw) return null;
      const n = /^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(raw) ? Number(raw) : NaN;
      if (!Number.isFinite(n) || Math.abs(n) > max) {
        errors.push(`${at(i, row, col)}: "${raw}" is not a ${col} in decimal degrees (-${max} to ${max})`);
        return null;
      }
      return n;
    };
    const hasLat = cell(row, "latitude").trim() !== "";
    const hasLon = cell(row, "longitude").trim() !== "";
    if (hasLat !== hasLon) errors.push(`${at(i, row, hasLat ? "longitude" : "latitude")}: empty; give both latitude and longitude, or neither`);
    else if (hasLat) {
      const lat = coord("latitude", 90);
      const lon = coord("longitude", 180);
      if (lat != null && lon != null) {
        extra.latitude = lat;
        extra.longitude = lon;
      }
    }

    const links: Draft["links"] = [];
    for (const role of roleColumns) for (const ref of split(cell(row, role))) links.push({ role, ref });
    const files: Draft["files"] = [];
    for (const kind of ["image", "iiif_info", "iiif_manifest"] as const) for (const v of split(cell(row, kind))) files.push({ kind, value: v, title: null, url: null, fileRow: null });
    drafts.push({
      key, row: i, parent: parentKey(row),
      fields: {
        level: level ?? "item", identifier, title: title ?? key, date_expression, ...dates,
        extent: text(cell(row, "extent")), creator_note: text(cell(row, "creator_note")), scope_content: text(cell(row, "scope_content")),
        arrangement: text(cell(row, "arrangement")), access_conditions: text(cell(row, "access_conditions")),
        reproduction_conditions: text(cell(row, "reproduction_conditions")), custodial_history: text(cell(row, "custodial_history")),
        notes: text(cell(row, "notes")), ...extra, published, created_at: now, updated_at: now,
      },
      links, subjects: split(cell(row, "subjects")), files,
    });
  });
  const draftByKey = new Map(drafts.map((d) => [d.key, d]));
  for (const f of INTERNAL_FIELDS) {
    if (withheld[f]) warnings.push(`${rt.name}: column "${f}" has ${withheld[f]} value(s); they are left out of the site and its downloads (internal information). Set publish_locations: yes in site.yml to publish them`);
  }

  // ---- locations.csv, container_sizes.csv: only checked here (counts in the warnings); the report is `npm run report:locations`
  const shelfReport = input.locations || input.containerSizes ? buildShelfReport({ records: rt, locations: input.locations, containerSizes: input.containerSizes }) : null;
  if (shelfReport) {
    errors.push(...shelfReport.errors);
    warnings.push(...shelfWarnings(shelfReport, input.locations?.name ?? rt.name, !!input.locations));
  }

  // ---- files.csv: more files per record, with titles
  if (input.files) {
    const t = input.files;
    const c = columns(t, FILE_COLUMNS, ["record_id"], errors);
    const g = (row: string[], n: string) => c.get(row, n);
    t.rows.forEach((row, i) => {
      const where = (col: string) => `${t.name} row ${rowNo(t, i)}, column ${col}`;
      const rid = g(row, "record_id").trim();
      const d = draftByKey.get(rid);
      if (!d) return errors.push(`${where("record_id")}: no row of ${rt.name} has id "${rid}"`);
      const given = (["image", "iiif_info", "iiif_manifest"] as const).filter((k) => g(row, k).trim());
      if (given.length !== 1) return errors.push(`${where("image")}: fill exactly one of image, iiif_info, iiif_manifest`);
      d.files.push({ kind: given[0], value: g(row, given[0]).trim(), title: orNull(g(row, "title")), url: orNull(g(row, "url")), fileRow: i });
    });
  }

  // ---- links to agents and subjects
  const extraAgents: string[] = []; // names used in records.csv but not in agents.csv
  for (const d of drafts) for (const l of d.links) if (!agentByRef.has(l.ref) && !extraAgents.includes(l.ref)) extraAgents.push(l.ref);
  for (const name of extraAgents) {
    agentRows.push({ key: name, row: -1, agent: { kind: site.agent_kind, name, dates: null, description: null, authority_uri: null } });
    agentByRef.set(name, agentRows.length - 1);
  }
  const extraSubjects: string[] = [];
  for (const d of drafts) for (const s of d.subjects) if (!subjectByRef.has(s) && !extraSubjects.includes(s)) extraSubjects.push(s);
  for (const term of extraSubjects) {
    subjectRows.push({ key: term, row: -1, subject: { term, scheme: null, authority_uri: null } });
    subjectByRef.set(term, subjectRows.length - 1);
  }

  // ---- numbers
  const prev = opts.idMap ?? { records: {}, agents: {}, subjects: {} };
  const idMap: IdMap = {
    records: assignIds(drafts.map((d) => d.key), prev.records),
    agents: assignIds(agentRows.map((a) => a.key), prev.agents),
    subjects: assignIds(subjectRows.map((s) => s.key), prev.subjects),
  };

  // ---- public records: published, and every ancestor published
  const memo = new Map<string, boolean>();
  const isPublic = (d: Draft): boolean => {
    if (memo.has(d.key)) return memo.get(d.key)!;
    memo.set(d.key, false);
    const p = d.parent ? draftByKey.get(d.parent) : null;
    const ok = d.fields.published === 1 && !inCycle.has(d.key) && (d.parent ? !!p && isPublic(p) : true);
    memo.set(d.key, ok);
    return ok;
  };
  const pub = drafts.filter(isPublic);
  const rootOf = (d: Draft): Draft => (d.parent && draftByKey.get(d.parent) ? rootOf(draftByKey.get(d.parent)!) : d);
  const siblingPos = new Map<string | null, number>();
  const records: ArchivalRecord[] = pub.map((d) => {
    const pos = (siblingPos.get(d.parent) ?? 0) + 1;
    siblingPos.set(d.parent, pos);
    return {
      id: idMap.records[d.key],
      parent_id: d.parent ? idMap.records[d.parent] : null,
      root_id: idMap.records[rootOf(d).key],
      position: pos,
      ...d.fields,
      repository_id: d.parent ? null : 1,
    } as ArchivalRecord;
  });
  // Field order as in a D1 export (id, parent_id, root_id, position, level, ...).
  const order = ["id", "parent_id", "root_id", "position", "level", "identifier", "title", "date_expression", "date_begin", "date_end", "extent", "creator_note", "scope_content", "arrangement", "access_conditions", "reproduction_conditions", "custodial_history", "notes", "published", "repository_id", "created_at", "updated_at"] as const;
  // The optional fields follow notes, only when set (a record without them looks as before).
  const optional = RECORD_OPTIONAL_COLUMNS as readonly (keyof ArchivalRecord)[];
  const ordered = records.map((r) => {
    const o: Record<string, unknown> = {};
    for (const k of order) {
      if (k === "published") for (const x of optional) if (r[x] != null) o[x] = r[x];
      o[k] = r[k];
      if (k === "date_end" && r.dates) o.dates = r.dates;
    }
    return o as unknown as ArchivalRecord;
  });

  const recordAgents: PublicExport["recordAgents"] = [];
  const recordSubjects: PublicExport["recordSubjects"] = [];
  const usedAgents = new Set<number>();
  const usedSubjects = new Set<number>();
  for (const d of pub) {
    const rid = idMap.records[d.key];
    const seen = new Set<string>();
    for (const l of d.links) {
      const a = agentRows[agentByRef.get(l.ref)!];
      const aid = idMap.agents[a.key];
      if (seen.has(`${l.role}:${aid}`)) continue;
      seen.add(`${l.role}:${aid}`);
      recordAgents.push({ record_id: rid, agent_id: aid, role: l.role });
      usedAgents.add(agentByRef.get(l.ref)!);
    }
    const seenS = new Set<number>();
    for (const s of d.subjects) {
      const sid = idMap.subjects[subjectRows[subjectByRef.get(s)!].key];
      if (seenS.has(sid)) continue;
      seenS.add(sid);
      recordSubjects.push({ record_id: rid, subject_id: sid });
      usedSubjects.add(subjectByRef.get(s)!);
    }
  }
  const agents: Agent[] = agentRows.flatMap((a, i) => (usedAgents.has(i) ? [{ id: idMap.agents[a.key], ...a.agent }] : []));
  const subjects: Subject[] = subjectRows.flatMap((s, i) => (usedSubjects.has(i) ? [{ id: idMap.subjects[s.key], ...s.subject }] : []));

  // ---- likely duplicates among the published agents and subjects (a warning only; merging is done in the CSV)
  const where = (t: Table | null | undefined, row: number) => (row >= 0 && t ? `${t.name} row ${rowNo(t, row)}` : "records.csv only");
  warnings.push(
    ...likelyDuplicates(
      agentRows.flatMap((a, i) => (usedAgents.has(i) ? [{ label: a.agent.name, extra: a.agent.dates, at: where(input.agents, a.row) }] : [])),
      "agents",
      "if they are different people, tell them apart with the dates column",
    ),
    ...likelyDuplicates(
      subjectRows.flatMap((s, i) => (usedSubjects.has(i) ? [{ label: s.subject.term, extra: s.subject.scheme, at: where(input.subjects, s.row) }] : [])),
      "subjects",
      "if they mean different things, tell them apart with the scheme column",
    ),
  );

  // ---- files
  const digitalObjects: ExportDigitalObject[] = [];
  const localFiles: LocalFile[] = [];
  const publicFileRows: number[] = [];
  for (const d of drafts) for (const f of d.files) {
    const where = f.fileRow != null ? `${input.files!.name} row ${rowNo(input.files!, f.fileRow)}, column ${f.kind}` : `${rt.name} row ${rowNo(rt, d.row)} (id "${d.key}"), column ${f.kind}`;
    const isUrl = /^https?:\/\//i.test(f.value);
    if (f.kind !== "image" && !isUrl) {
      errors.push(`${where}: "${f.value}" is not an http(s) URL`);
      continue;
    }
    let path: string | null = null;
    if (f.kind === "image" && !isUrl) {
      path = f.value.replace(/\\/g, "/").replace(/^\.\//, "").replace(new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`), "");
      if (/^[a-z]+:/i.test(path) || path.startsWith("/") || path.split("/").includes("..") || !path) {
        errors.push(`${where}: "${f.value}" must be a file name inside the images folder (no "..", no absolute path) or an http(s) URL`);
        continue;
      }
    }
    if (f.url && !/^https?:\/\//i.test(f.url)) errors.push(`${where.replace(/column \w+$/, "column url")}: "${f.url}" is not an http(s) URL`);
    if (!isPublic(d)) continue;
    const record_id = idMap.records[d.key];
    const o: ExportDigitalObject = {
      id: digitalObjects.length + 1, record_id, position: d.files.indexOf(f) + 1, title: f.title,
      r2_key: null, url: null, mime: null, size: null, published: 1,
    };
    if (path) {
      o.r2_key = prefix + path;
      o.url = f.url;
      o.mime = mimeFromName(path);
      localFiles.push({ key: o.r2_key, path, object: o });
    } else if (f.kind === "image") {
      o.url = f.value;
      o.mime = mimeFromName(f.value);
    } else if (f.kind === "iiif_info") {
      const base = f.value.replace(/\/info\.json$/i, "").replace(/\/+$/, "");
      o.iiif_service = base;
      // Image API 3 syntax; the build script switches to "full/full" when info.json says version 2.
      o.url = `${base}/full/max/0/default.jpg`;
      o.mime = "image/jpeg";
    } else {
      o.url = f.value;
      o.mime = "application/ld+json";
      o.iiif_manifest = true;
    }
    digitalObjects.push(o);
    if (f.fileRow != null) publicFileRows.push(f.fileRow);
  }

  const data: PublicExport = {
    format: "archives-lite-public-export",
    version: 2,
    exportedAt: now,
    source: "csv",
    repositories: records.some((r) => r.parent_id == null) ? [{ id: 1, code: site.repository_code, name: site.agency, published: 1 }] : [],
    records: ordered,
    agents,
    subjects,
    recordAgents,
    recordSubjects,
    digitalObjects,
    site: {
      name: site.name, agency: site.agency, language: site.language, base: site.base, url: site.url, theme: site.theme,
      roleLabels: site.roles,
      ...(site.search_variants ? { searchVariants: site.search_variants } : {}),
      // The file keeps only its extension: build-from-csv copies it beside export.json under this name.
      ...(site.hero_image ? { hero: { file: "hero" + site.hero_image.slice(site.hero_image.lastIndexOf(".")).toLowerCase().replace(".jpeg", ".jpg"), credit: site.hero_credit, ...(site.hero_credit_url ? { creditUrl: site.hero_credit_url } : {}) } } : {}),
    },
  };
  // With publish_locations, the labels of the shelves the public records name (so the inventory page can show them). Never capacities.
  if (shelfReport && site.publish_locations && input.locations) {
    const used = new Set(records.flatMap((r) => (r.location ?? "").split(";").map((x) => shelfKey(x)).filter(Boolean)));
    const labels = shelfReport.shelves.filter((x) => x.label && used.has(shelfKey(x.code))).map((x) => ({ code: x.code, label: x.label }));
    if (labels.length) data.locations = labels;
  }
  return {
    data, errors, warnings, idMap, localFiles,
    publicRows: {
      records: pub.map((d) => d.row),
      agents: agentRows.flatMap((a, i) => (usedAgents.has(i) && a.row >= 0 ? [a.row] : [])),
      subjects: subjectRows.flatMap((s, i) => (usedSubjects.has(i) && s.row >= 0 ? [s.row] : [])),
      files: publicFileRows,
    },
  };
}

/**
 * Indexes of the columns of a records.csv header that hold internal information (`location`,
 * `container_barcode`, under any accepted spelling). The build drops them from the downloadable copy of
 * records.csv unless site.yml sets publish_locations.
 */
export function internalColumnIndexes(header: string[]): number[] {
  const internal: readonly string[] = INTERNAL_FIELDS;
  return header.flatMap((h, i) => {
    const k = h.trim().toLowerCase();
    return internal.includes(ATOM_ALIAS_LC[k] ?? COLUMN_ALIASES[k] ?? k) ? [i] : [];
  });
}
