// The internal build file of the public site (apps/public/data/export.json) and the CSV columns
// that describe the same data. The CSV is the user format; export.json is what apps/public reads.

import { CONTAINER_FIELDS, ISAD_EXTRA_FIELDS, LIST_NOTE_FIELDS, NOTE_EXTRA_FIELDS, type Agent, type ArchivalRecord, type DigitalObject, type Repository, type Subject } from "../model.ts";

/**
 * A file of a record, as in export.json. The optional fields below are additions for CSV-built sites;
 * a site built from D1 never has them, and apps/public works without reading them (see docs/notes/csv-input.md).
 */
export interface ExportDigitalObject extends DigitalObject {
  /** Base URI of a IIIF Image API service (no "/info.json"); `url` then points at a full-size JPEG from it. */
  iiif_service?: string;
  /** Type of that service, from its info.json: "ImageService2" or "ImageService3". */
  iiif_service_type?: "ImageService2" | "ImageService3";
  /** True when `url` is an existing IIIF Presentation manifest, to be linked as it is. */
  iiif_manifest?: boolean;
}

/** Site settings carried in export.json by CSV builds (from site.yml). */
export interface ExportSite {
  name: string;
  agency: string;
  language: "ja" | "en";
  base: string;
  url: string;
  theme: "ldas" | "aspace";
  /** Labels of agent roles beyond creator, subject and source. */
  roleLabels: Record<string, { en: string; ja: string }>;
  /** site.yml search_variants: extra old/variant -> current pairs for search, "oldnew" repeated. Absent when not set. */
  searchVariants?: string;
  /** site.yml hero_image: the picture behind the top page's search area, copied beside export.json as `file`. Absent when not set. */
  hero?: { file: string; credit: string; creditUrl?: string };
}

export interface PublicExport {
  format: "archives-lite-public-export";
  version: 2;
  exportedAt: string;
  /** "local" / "remote" (D1) or "csv". */
  source: string;
  repositories: Repository[];
  records: ArchivalRecord[];
  agents: Agent[];
  subjects: Subject[];
  /** `role` is creator, subject, source, or a role declared in site.yml (a CSV column). */
  recordAgents: { record_id: number; agent_id: number; role: string }[];
  recordSubjects: { record_id: number; subject_id: number }[];
  digitalObjects: ExportDigitalObject[];
  /** CSV builds only. */
  site?: ExportSite;
  /** CSV builds only: the CSV files offered for download, as paths relative to export.json. */
  download?: Record<string, string>;
  /** CSV builds with publish_locations: yes only: the code and label of the shelves that public records name (locations.csv). */
  locations?: { code: string; label: string }[];
}

/** Record fields carried by records.csv, in column order. `date` is date_expression. Role columns go after notes. */
export const RECORD_FIELD_COLUMNS = [
  "id",
  "parent_id",
  "level",
  "identifier",
  "title",
  "date",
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
] as const;
/**
 * Optional record columns: the ISAD(G) elements not in the list above, then a place for maps.
 * They go after `notes` (before the role columns) and exportToCsv writes only those that hold a value.
 */
export const RECORD_OPTIONAL_COLUMNS = [...ISAD_EXTRA_FIELDS, ...NOTE_EXTRA_FIELDS, ...LIST_NOTE_FIELDS, ...CONTAINER_FIELDS, "place", "latitude", "longitude"] as const;
/** Columns after the agent role columns. */
export const RECORD_TAIL_COLUMNS = ["subjects", "image", "iiif_info", "iiif_manifest", "published"] as const;
/** Other spellings accepted in headers. */
export const COLUMN_ALIASES: Record<string, string> = {
  date_expression: "date",
  scope_and_content: "scope_content",
  parent: "parent_id",
  parent_identifier: "parent_id",
  iiif_info_json: "iiif_info",
  manifest: "iiif_manifest",
  biographical_history: "admin_history",
  bioghist: "admin_history",
  immediate_source: "acquisition_source",
  languages: "language",
  physical_characteristics_note: "physical_characteristics",
  related_units: "related_materials",
  rules: "rules_conventions",
  physfacet: "physical_facet",
  materialspec: "material_specifics",
  legalstatus: "legal_status",
  prefercite: "preferred_citation",
  separatedmaterial: "separated_material",
  fileplan: "file_plan",
  containers: "container",
  barcode: "container_barcode",
  lat: "latitude",
  lon: "longitude",
  lng: "longitude",
};

/**
 * Column names of AtoM's archival description CSV (ISAD template), accepted as aliases of ours.
 * Verified against artefactual/atom qa/2.x lib/task/import/example/isad/example_information_objects_isad.csv
 * (commit 69a949d, 2025-03-04). AtoM separates repeated values with "|"; in these columns "|" is read as ";"
 * (see ATOM_PIPE_COLUMNS). AtoM's "language", "title", "identifier", "arrangement", "appraisal", "accruals"
 * are spelled as ours and need no alias.
 */
export const ATOM_ALIASES: Record<string, string> = {
  legacyId: "id",
  parentId: "parent_id",
  levelOfDescription: "level",
  extentAndMedium: "extent",
  archivalHistory: "custodial_history",
  acquisition: "acquisition_source",
  scopeAndContent: "scope_content",
  accessConditions: "access_conditions",
  reproductionConditions: "reproduction_conditions",
  languageNote: "language_note",
  physicalCharacteristics: "physical_characteristics",
  findingAids: "finding_aids",
  locationOfOriginals: "originals_location",
  locationOfCopies: "copies_location",
  relatedUnitsOfDescription: "related_materials",
  publicationNote: "publication_note",
  generalNote: "notes",
  archivistNote: "archivist_note",
  sources: "archivist_note", // AtoM splits ISAD 3.7.1 into "Sources" and "Archivist's note"
  rules: "rules_conventions",
  revisionHistory: "description_dates",
  eventDates: "date",
  eventStartDates: "date_begin",
  eventEndDates: "date_end",
  eventActors: "creator",
  subjectAccessPoints: "subjects",
  placeAccessPoints: "place",
  nameAccessPoints: "subject",
  digitalObjectURI: "image",
  digitalObjectPath: "image",
  publicationStatus: "published",
  physicalObjectName: "container", // AtoM physical storage: the name is the container
  physicalObjectLocation: "location",
};
/** AtoM columns whose values are "|"-separated lists. Events: only the first event is read. */
export const ATOM_PIPE_COLUMNS = new Set([
  "eventActors", "subjectAccessPoints", "placeAccessPoints", "nameAccessPoints", "digitalObjectURI", "digitalObjectPath",
  "generalNote", "publicationNote", "archivistNote", "physicalObjectName", "physicalObjectLocation", "eventDates", "eventStartDates", "eventEndDates", "language",
]);
/** Canonical columns that may be filled from two AtoM columns at once (values are joined). */
export const MERGEABLE_COLUMNS = new Set(["image", "archivist_note"]);
/** AtoM columns with no place in archives-lite: accepted and ignored, with a warning. */
export const ATOM_IGNORED_COLUMNS = new Set([
  "qubitParentSlug", "accessionNumber", "repository", "script", "genreAccessPoints", "descriptionIdentifier",
  "institutionIdentifier", "descriptionStatus", "levelOfDetail", "languageOfDescription", "scriptOfDescription",
  "physicalObjectType", "alternativeIdentifiers",
  "alternativeIdentifierLabels", "eventTypes", "eventActorHistories", "culture",
]);
export const AGENT_COLUMNS = ["id", "name", "kind", "dates", "description", "authority_uri"] as const;
export const SUBJECT_COLUMNS = ["id", "term", "scheme", "authority_uri"] as const;
/** Optional columns of agents.csv and subjects.csv (written only when used). */
export const NAME_OPTIONAL_COLUMNS = ["sort_name"] as const;
export const FILE_COLUMNS = ["record_id", "image", "iiif_info", "iiif_manifest", "title", "url"] as const;
/** Separator of several values in one cell (agents, subjects, images). */
export const MULTI_SEPARATOR = ";";
