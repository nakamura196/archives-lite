// Shelves and free space: locations.csv (one row per shelf or place) and container_sizes.csv (a width per container
// type) are read together with the records' `container`, `container_barcode` and `location` columns.
// The result is for staff only (see docs/notes/locations.md): nothing here reaches export.json, except the labels of
// the shelves in use when site.yml says publish_locations. Pure: no file access.
//
// Model (a deliberate reduction of ArchivesSpace 4.2.1's space calculator, which packs 3-D container profiles into
// 3-D location profiles with a stacking limit): a shelf has one capacity, the usable length of the shelf in
// millimetres; a container takes its width in millimetres; free space = capacity - sum of the widths of the
// containers on it. Stacking and depth are not modelled.

import { ATOM_ALIASES, COLUMN_ALIASES } from "./format.ts";
import type { Table } from "./text.ts";

export const LOCATION_COLUMNS = ["code", "label", "capacity"] as const;
export const CONTAINER_SIZE_COLUMNS = ["type", "width"] as const;

export interface Shelf { code: string; label: string; /** Usable length in mm, or null when not given. */ capacity: number | null }

/** Normalised form for comparing codes and types: width, case and surrounding spaces are ignored. */
export const shelfKey = (s: string) => s.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ");

const rowNo = (t: Table, i: number) => t.rowNumbers?.[i] ?? i + 2;
const NUMBER = /^\d+(\.\d+)?$/;

function readTable(t: Table, allowed: readonly string[], required: string, errors: string[]): ((row: string[], n: string) => string) | null {
  const idx = new Map<string, number>();
  t.header.forEach((h, i) => {
    if (!h) return;
    if (!allowed.includes(h)) errors.push(`${t.name}: unknown column "${h}" (columns: ${allowed.join(", ")})`);
    else if (idx.has(h)) errors.push(`${t.name}: column "${h}" appears twice`);
    else idx.set(h, i);
  });
  if (!idx.has(required)) {
    errors.push(`${t.name}: required column "${required}" is missing`);
    return null;
  }
  return (row, n) => (idx.has(n) ? row[idx.get(n)!] ?? "" : "").trim();
}

/** locations.csv: code (matches the records' `location`), label, capacity (usable length in mm). */
export function readLocations(t: Table | null | undefined, errors: string[]): Shelf[] {
  if (!t) return [];
  const g = readTable(t, LOCATION_COLUMNS, "code", errors);
  if (!g) return [];
  const seen = new Map<string, number>();
  const out: Shelf[] = [];
  t.rows.forEach((row, i) => {
    const where = (col: string) => `${t.name} row ${rowNo(t, i)}, column ${col}`;
    const code = g(row, "code");
    if (!code) return void errors.push(`${where("code")}: empty`);
    const k = shelfKey(code);
    if (seen.has(k)) return void errors.push(`${where("code")}: same code as row ${seen.get(k)}`);
    seen.set(k, rowNo(t, i));
    const cap = g(row, "capacity");
    let capacity: number | null = null;
    if (cap) {
      if (!NUMBER.test(cap)) errors.push(`${where("capacity")}: "${cap}" is not a length in millimetres (digits only, e.g. 900)`);
      else capacity = Number(cap);
    }
    out.push({ code, label: g(row, "label"), capacity });
  });
  return out;
}

/** container_sizes.csv: type (the container's name without its number: "Box"), width (mm along the shelf). */
export function readContainerSizes(t: Table | null | undefined, errors: string[]): Map<string, number> {
  const out = new Map<string, number>();
  if (!t) return out;
  const g = readTable(t, CONTAINER_SIZE_COLUMNS, "type", errors);
  if (!g) return out;
  if (!t.header.includes("width")) errors.push(`${t.name}: required column "width" is missing`);
  t.rows.forEach((row, i) => {
    const where = (col: string) => `${t.name} row ${rowNo(t, i)}, column ${col}`;
    const type = g(row, "type");
    if (!type) return void errors.push(`${where("type")}: empty`);
    const w = g(row, "width");
    if (!NUMBER.test(w) || Number(w) <= 0) return void errors.push(`${where("width")}: "${w}" is not a width in millimetres (digits only, e.g. 100)`);
    if (out.has(shelfKey(type))) return void errors.push(`${where("type")}: "${type}" appears twice`);
    out.set(shelfKey(type), Number(w));
  });
  return out;
}

/** "Box 10" -> "Box", "箱3" -> "箱", "Box 3, Folder 12" -> "Box" (the unit is the text before the first comma). */
export function containerType(unit: string): string {
  return unit.normalize("NFKC").replace(/[\s\-_.:#]*\d[\dA-Za-z\-.]*$/, "").trim();
}

/** The location of the i-th container entry of a record: one value applies to all; else values pair with entries in order. */
export function entryLocation(location: string | null | undefined, entries: number, i: number): string | null {
  const parts = (location ?? "").split(";").map((s) => s.trim());
  const given = parts.filter(Boolean);
  if (!given.length) return null;
  if (parts.length === 1) return parts[0];
  return parts.length === entries ? parts[i] || null : null;
}

export interface ShelfContainer {
  /** The unit shown: the container entry up to its first comma ("Box 3"). */
  name: string;
  type: string;
  barcode: string | null;
  /** Top-level collection (its identifier or id) when the container is identified by name; empty with a barcode. */
  collection: string;
  /** Width in mm, or null (unknown: no size was given for its type). */
  width: number | null;
  records: number;
  /** Distinct location codes found for it, in order of first appearance. */
  codes: string[];
}
export interface ShelfRow extends Shelf {
  containers: ShelfContainer[];
  used: number;
  /** Containers on the shelf with no known width: `used` is then a lower bound. */
  unknownSize: number;
  /** capacity - used; null when the capacity is unknown. When unknownSize > 0 it is an upper bound. */
  free: number | null;
}
export interface ShelfReport {
  shelves: ShelfRow[];
  noLocation: ShelfContainer[];
  /** Location codes used by records but absent from locations.csv (only when locations.csv was given). */
  unknownCodes: { code: string; containers: ShelfContainer[] }[];
  /** The same container with different locations; it is counted once, on the first. */
  conflicts: ShelfContainer[];
  /** Record rows whose location values cannot be paired with their containers. */
  mismatches: string[];
  /** Container types with no width. */
  unknownTypes: string[];
  containers: number;
  errors: string[];
}

export interface ShelfInput { records: Table; locations?: Table | null; containerSizes?: Table | null }

const lc = (m: Record<string, string>) => Object.fromEntries(Object.entries(m).map(([k, v]) => [k.toLowerCase(), v]));
const ALIAS = { ...lc(ATOM_ALIASES), ...COLUMN_ALIASES };
const columnOf = (header: string[], name: string) => header.findIndex((h) => (ALIAS[h] ?? h) === name);

/** Staff report: which containers are on which shelf, how much room is left, and what does not add up. Every row counts, published or not. */
export function buildShelfReport(input: ShelfInput): ShelfReport {
  const errors: string[] = [];
  const shelves = readLocations(input.locations, errors);
  const sizes = readContainerSizes(input.containerSizes, errors);
  const t = input.records;
  const c = Object.fromEntries(["id", "parent_id", "identifier", "container", "container_barcode", "location"].map((n) => [n, columnOf(t.header, n)]));
  const cell = (row: string[], n: string) => (c[n] >= 0 ? row[c[n]] ?? "" : "").trim();

  const parent = new Map<string, string>();
  const identifier = new Map<string, string>();
  for (const row of t.rows) {
    const id = cell(row, "id");
    if (!id) continue;
    parent.set(id, cell(row, "parent_id"));
    identifier.set(id, cell(row, "identifier") || id);
  }
  const rootOf = (id: string) => {
    let k = id;
    for (let n = 0; n < 1000 && parent.get(k) && parent.has(parent.get(k)!); n++) k = parent.get(k)!;
    return k;
  };

  // A barcode is often typed on one record of a box only. When a name has exactly one barcode within its collection, the
  // rows without a barcode mean that same container; with several barcodes it is not clear which, so they stay apart.
  const collectionOf = (row: string[]) => identifier.get(rootOf(cell(row, "id"))) ?? "";
  const nameKey = (collection: string, name: string) => `${shelfKey(collection)}|${shelfKey(name)}`;
  const split = (s: string) => s.split(";").map((x) => x.trim());
  const barcodesOfName = new Map<string, Map<string, string>>();
  for (const row of t.rows) {
    const barcodes = split(cell(row, "container_barcode"));
    split(cell(row, "container")).filter(Boolean).forEach((entry, k) => {
      if (!barcodes[k]) return;
      const nk = nameKey(collectionOf(row), entry.split(",")[0]);
      barcodesOfName.set(nk, (barcodesOfName.get(nk) ?? new Map()).set(shelfKey(barcodes[k]), barcodes[k]));
    });
  }

  const found = new Map<string, ShelfContainer & { codeKeys: Set<string> }>();
  const mismatches: string[] = [];
  t.rows.forEach((row, i) => {
    const entries = split(cell(row, "container")).filter(Boolean);
    if (!entries.length) return;
    const id = cell(row, "id");
    const where = `${t.name} row ${rowNo(t, i)}${id ? ` (id "${id}")` : ""}`;
    const barcodes = split(cell(row, "container_barcode"));
    const locRaw = cell(row, "location");
    const nLoc = locRaw.split(";").length;
    if (nLoc > 1 && nLoc !== entries.length && locRaw.split(";").some((s) => s.trim())) {
      mismatches.push(`${where}: ${nLoc} locations for ${entries.length} containers; give one location, or one for each container in order`);
    }
    const collection = collectionOf(row);
    entries.forEach((entry, k) => {
      const name = entry.split(",")[0].trim();
      const named = barcodesOfName.get(nameKey(collection, name));
      const barcode = barcodes[k] || (named?.size === 1 ? [...named.values()][0] : null);
      const key = barcode ? `bc:${shelfKey(barcode)}` : nameKey(collection, name);
      let f = found.get(key);
      if (!f) {
        const type = containerType(name);
        f = { name, type, barcode, collection: barcode ? "" : collection, width: sizes.get(shelfKey(type)) ?? null, records: 0, codes: [], codeKeys: new Set() };
        found.set(key, f);
      }
      f.records++;
      const code = entryLocation(locRaw, entries.length, k);
      if (code && !f.codeKeys.has(shelfKey(code))) {
        f.codeKeys.add(shelfKey(code));
        f.codes.push(code);
      }
    });
  });

  const byCode = new Map(shelves.map((s) => [shelfKey(s.code), { ...s, containers: [] as ShelfContainer[], used: 0, unknownSize: 0, free: null as number | null }]));
  const noLocation: ShelfContainer[] = [];
  const conflicts: ShelfContainer[] = [];
  const unknown = new Map<string, { code: string; containers: ShelfContainer[] }>();
  const unknownTypes = new Set<string>();
  const list = [...found.values()].map(({ codeKeys: _k, ...f }) => f);
  for (const f of list) {
    if (f.width == null) unknownTypes.add(f.type || f.name);
    if (!f.codes.length) { noLocation.push(f); continue; }
    if (f.codes.length > 1) conflicts.push(f);
    const code = f.codes[0];
    const shelf = byCode.get(shelfKey(code));
    if (shelf) shelf.containers.push(f);
    else if (input.locations) {
      const u = unknown.get(shelfKey(code)) ?? { code, containers: [] };
      u.containers.push(f);
      unknown.set(shelfKey(code), u);
    } else {
      byCode.set(shelfKey(code), { code, label: "", capacity: null, containers: [f], used: 0, unknownSize: 0, free: null });
    }
  }
  const rows = [...byCode.values()];
  for (const s of rows) {
    for (const f of s.containers) f.width == null ? s.unknownSize++ : (s.used += f.width);
    s.free = s.capacity == null ? null : s.capacity - s.used;
  }
  return { shelves: rows, noLocation, unknownCodes: [...unknown.values()], conflicts, mismatches, unknownTypes: [...unknownTypes], containers: list.length, errors };
}

/**
 * Warnings for the build when locations.csv or container_sizes.csv exists. Counts only: location codes stay out of
 * build logs (CI logs of a public repository are public); `npm run report:locations` lists the details.
 */
export function shelfWarnings(r: ShelfReport, name: string, givenLocations: boolean): string[] {
  const w: string[] = [];
  const hint = " (details: npm run report:locations -- <data folder>)";
  if (r.noLocation.length) w.push(`${name}: ${r.noLocation.length} of ${r.containers} container(s) have no location${hint}`);
  if (givenLocations && r.unknownCodes.length) w.push(`${name}: ${r.unknownCodes.length} location code(s) used by records are not in locations.csv${hint}`);
  if (r.conflicts.length) w.push(`${name}: ${r.conflicts.length} container(s) are given more than one location${hint}`);
  for (const m of r.mismatches.slice(0, 5)) w.push(m);
  if (r.mismatches.length > 5) w.push(`${name}: ... and ${r.mismatches.length - 5} more rows whose locations do not pair with their containers`);
  const over = r.shelves.filter((s) => s.free != null && s.free < 0).length;
  if (over) w.push(`${name}: ${over} shelf(ves) hold more than their capacity${hint}`);
  const unsized = r.shelves.filter((s) => s.capacity != null && s.unknownSize).length;
  if (unsized) w.push(`${name}: ${unsized} shelf(ves) with a capacity hold containers of unknown width, so their free space is not known; add the container types to container_sizes.csv${hint}`);
  return w;
}
