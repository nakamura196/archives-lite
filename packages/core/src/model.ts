// Data model shared by the admin app (Worker + SPA), the public site and scripts.
// Field names follow ISAD(G) elements; the mapping to EAD3 is in ead3.ts.

export const LEVELS = ["fonds", "collection", "subfonds", "series", "subseries", "file", "item"] as const;
export type Level = (typeof LEVELS)[number];

export const AGENT_KINDS = ["person", "corporate", "family"] as const;
export type AgentKind = (typeof AGENT_KINDS)[number];

export const AGENT_ROLES = ["creator", "subject", "source"] as const;
export type AgentRole = (typeof AGENT_ROLES)[number];

/** One unit of description at any level (ArchivesSpace: resource or archival_object). */
export interface ArchivalRecord {
  id: number;
  parent_id: number | null;
  root_id: number | null;
  position: number;
  level: Level;
  identifier: string | null;
  title: string;
  /** Free-text date as it should be displayed (ISAD 3.1.3). */
  date_expression: string | null;
  /** Normalised ISO 8601 bounds (YYYY, YYYY-MM or YYYY-MM-DD) used for sorting and filtering. */
  date_begin: string | null;
  date_end: string | null;
  /** CSV builds only, when the record has two or more date ranges: each range. date_begin/date_end then hold the overall span. */
  dates?: { begin: string | null; end: string | null }[];
  /** Free text; several extents are separated by ";" (extentList). */
  extent: string | null;
  creator_note: string | null;
  scope_content: string | null;
  arrangement: string | null;
  access_conditions: string | null;
  reproduction_conditions: string | null;
  custodial_history: string | null;
  notes: string | null;
  // ISAD(G) elements that only CSV-built sites carry (not in D1 yet). Absent when empty.
  // The crosswalk to EAD3, ArchivesSpace, AtoM and RiC-O is in docs/notes/crosswalk.md.
  /** 3.2.2 Administrative / biographical history. */
  admin_history?: string | null;
  /** 3.2.4 Immediate source of acquisition or transfer. */
  acquisition_source?: string | null;
  /** 3.3.2 Appraisal, destruction and scheduling information. */
  appraisal?: string | null;
  /** 3.3.3 Accruals. */
  accruals?: string | null;
  /** 3.4.3 Language(s) of the material: ISO 639 codes (2 or 3 letters, lower case), separated by ";". */
  language?: string | null;
  /** 3.4.3 Language / scripts of the material, as free text. */
  language_note?: string | null;
  /** 3.4.4 Physical characteristics and technical requirements. */
  physical_characteristics?: string | null;
  /** 3.4.5 Finding aids. */
  finding_aids?: string | null;
  /** 3.5.1 Existence and location of originals. */
  originals_location?: string | null;
  /** 3.5.2 Existence and location of copies. */
  copies_location?: string | null;
  /** 3.5.3 Related units of description. */
  related_materials?: string | null;
  /** 3.5.4 Publication note. */
  publication_note?: string | null;
  /** 3.7.1 Archivist's note. */
  archivist_note?: string | null;
  /** 3.7.2 Rules or conventions. */
  rules_conventions?: string | null;
  /** 3.7.3 Date(s) of descriptions. */
  description_dates?: string | null;
  // ArchivesSpace note types with no ISAD(G) number, and containers (docs/notes/crosswalk.md, 2026-12-11).
  /** A short summary of the record (EAD abstract; ArchivesSpace "Abstract"). */
  abstract?: string | null;
  /** Dimensions (EAD physdesc, ArchivesSpace "Dimensions"). Free text. */
  dimensions?: string | null;
  /** Physical facet: material, technique, colour (EAD physdesc, ArchivesSpace "Physical Facet"). */
  physical_facet?: string | null;
  /** Material specific details, e.g. scale of maps (EAD materialspec). */
  material_specifics?: string | null;
  /** Legal status (EAD legalstatus). */
  legal_status?: string | null;
  /** Preferred citation (EAD prefercite). */
  preferred_citation?: string | null;
  /** Materials separated from the unit (EAD separatedmaterial). */
  separated_material?: string | null;
  /** File plan: the scheme by which files were arranged (EAD fileplan). */
  file_plan?: string | null;
  /** Bibliography: one reference per line (EAD bibliography; ArchivesSpace "Bibliography"). See notes-list.ts. */
  bibliography?: string | null;
  /** Index: one entry per line, "term | reference" (EAD index; ArchivesSpace "Index"). See notes-list.ts. */
  index?: string | null;
  /** Containers (free text such as "Box 3, Folder 12"); ";" separates several containers. Public. */
  container?: string | null;
  /** Barcodes of the containers, ";"-separated in the order of `container`. Internal: left out of the build unless site.yml sets publish_locations. */
  container_barcode?: string | null;
  /** Where the material is kept (shelf, room). Internal: left out of the build unless site.yml sets publish_locations. */
  location?: string | null;
  /** A place associated with the record (free text), for maps. */
  place?: string | null;
  /** WGS 84 decimal degrees, -90..90 and -180..180; both or neither. */
  latitude?: number;
  longitude?: number;
  published: 0 | 1;
  /** Set on top-level records only; children belong to their root's repository. */
  repository_id: number | null;
  created_at: string;
  updated_at: string;
}

/** A holding institution (ArchivesSpace: repository). Its switch hides or shows all of its collections. */
export interface Repository {
  id: number;
  code: string;
  name: string;
  published: 0 | 1;
}

/** Why a record that is marked published still does not appear on the public site. */
export type PublicBlock = { by: "repository"; repository: Repository } | { by: "ancestor"; id: number; title: string } | null;

/** Fields an editor may change. */
export const EDITABLE_FIELDS = [
  "level",
  "identifier",
  "title",
  "date_expression",
  "date_begin",
  "date_end",
  "extent",
  "creator_note",
  "scope_content",
  "arrangement",
  "access_conditions",
  "reproduction_conditions",
  "custodial_history",
  "notes",
  "published",
] as const;
export type EditableField = (typeof EDITABLE_FIELDS)[number];

/** The optional ISAD(G) text fields of ArchivalRecord, in ISAD(G) order (see the interface). */
export const ISAD_EXTRA_FIELDS = [
  "admin_history",
  "acquisition_source",
  "appraisal",
  "accruals",
  "language",
  "language_note",
  "physical_characteristics",
  "finding_aids",
  "originals_location",
  "copies_location",
  "related_materials",
  "publication_note",
  "archivist_note",
  "rules_conventions",
  "description_dates",
] as const;
export type IsadExtraField = (typeof ISAD_EXTRA_FIELDS)[number];

/** Optional note fields that are not ISAD(G) elements (ArchivesSpace note types), plain text like the ISAD ones. */
export const NOTE_EXTRA_FIELDS = [
  "abstract",
  "dimensions",
  "physical_facet",
  "material_specifics",
  "legal_status",
  "preferred_citation",
  "separated_material",
  "file_plan",
] as const;
export type NoteExtraField = (typeof NOTE_EXTRA_FIELDS)[number];

/** List notes: several entries in one cell, one per line (see notes-list.ts). */
export const LIST_NOTE_FIELDS = ["bibliography", "index"] as const;
export type ListNoteField = (typeof LIST_NOTE_FIELDS)[number];

/** Optional fields that locate the material. `container` is public; the other two are internal (see PUBLISH_LOCATIONS in csv/site.ts). */
export const CONTAINER_FIELDS = ["container", "container_barcode", "location"] as const;
/** The container fields that stay out of every public output unless site.yml sets `publish_locations`. */
export const INTERNAL_FIELDS = ["container_barcode", "location"] as const;

/** The containers of a record: the container text split at ";" (like extentList). */
export function containerList(container: string | null | undefined): string[] {
  return (container ?? "").split(";").map((s) => s.trim()).filter(Boolean);
}

export interface Agent {
  id: number;
  kind: AgentKind;
  name: string;
  dates: string | null;
  description: string | null;
  authority_uri: string | null;
  /** Reading used to sort indexes (e.g. kana for a kanji name). CSV builds only; absent when empty. */
  sort_name?: string | null;
}

export interface Subject {
  id: number;
  term: string;
  scheme: string | null;
  authority_uri: string | null;
  /** Reading used to sort indexes. CSV builds only; absent when empty. */
  sort_name?: string | null;
}

export interface DigitalObject {
  id: number;
  record_id: number;
  position: number;
  title: string | null;
  /** Key in the R2 bucket, when the file is stored by this system. */
  r2_key: string | null;
  /** External URL, when the file lives elsewhere (ArchivesSpace style). */
  url: string | null;
  mime: string | null;
  size: number | null;
  published: 0 | 1;
  /** Pixel size of a JPEG or PNG. Not in D1: only the public export (scripts/add-image-sizes.mjs) fills it, for IIIF manifests. */
  width?: number;
  height?: number;
}

export interface RecordDetail extends ArchivalRecord {
  ancestors: Pick<ArchivalRecord, "id" | "title" | "level" | "identifier" | "published">[];
  /** The repository of the record's collection. */
  repository: Repository | null;
  /** The nearest unpublished repository or ancestor, if any. */
  public_block: PublicBlock;
  agents: (Agent & { role: AgentRole })[];
  subjects: Subject[];
  digital_objects: DigitalObject[];
  child_count: number;
}

/** Light node used to draw trees. */
export interface TreeNode {
  id: number;
  parent_id: number | null;
  position: number;
  level: Level;
  identifier: string | null;
  title: string;
  date_expression: string | null;
  published: 0 | 1;
}

export function isLevel(v: unknown): v is Level {
  return typeof v === "string" && (LEVELS as readonly string[]).includes(v);
}

/** The extents of a record: the extent text split at ";" (ArchivesSpace imports join several extents so). */
export function extentList(extent: string | null | undefined): string[] {
  return (extent ?? "").split(";").map((s) => s.trim()).filter(Boolean);
}

/** Build a parent → children map from a flat list, children sorted by position. */
export function childrenMap<T extends { id: number; parent_id: number | null; position: number }>(
  rows: T[],
): Map<number | null, T[]> {
  const map = new Map<number | null, T[]>();
  for (const r of rows) {
    const list = map.get(r.parent_id) ?? [];
    list.push(r);
    map.set(r.parent_id, list);
  }
  for (const list of map.values()) list.sort((a, b) => a.position - b.position || a.id - b.id);
  return map;
}

/** One page of a long list. `total` counts the whole list, not just `items`. */
export interface Page<T> {
  items: T[];
  total: number;
  offset: number;
  limit: number;
}

/** Default and largest page sizes for the admin API. */
export const PAGE_SIZE = 100;
export const MAX_PAGE_SIZE = 500;
