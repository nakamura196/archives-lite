// The element -> column tables of the EAD and MARC importers (import-xml.ts). Everything that says
// "this element goes to that column" is here, so that a new column is one new line.
//
// A target column that records.csv does not have (yet) is not an error: the importer then writes the text into
// `notes` with the label, so nothing is lost. When a column is added to format.ts (RECORD_OPTIONAL_COLUMNS),
// the entries below that name it start to fill it, with no other change.

/** Where the text of one element goes. */
export interface Target {
  /** Column of records.csv. */
  column: string;
  /** Used when the text goes to `notes` (no such column), and for `keepLabel`. */
  label: string;
  /** Always write "Label: text", even into a column of its own (text that shares a column with another element). */
  keepLabel?: boolean;
}

const t = (column: string, label: string, keepLabel = false): Target => ({ column, label, keepLabel });

/** EAD (2002 and EAD3) elements that hold text, wherever they stand (archdesc, c, did). */
export const EAD_TEXT_ELEMENTS: Record<string, Target> = {
  bioghist: t("admin_history", "Biographical history"),
  custodhist: t("custodial_history", "Custodial history"),
  acqinfo: t("acquisition_source", "Acquisition information"),
  immediatesourceacquisition: t("acquisition_source", "Immediate source of acquisition"),
  scopecontent: t("scope_content", "Scope and content"),
  abstract: t("abstract", "Abstract"),
  appraisal: t("appraisal", "Appraisal"),
  accruals: t("accruals", "Accruals"),
  arrangement: t("arrangement", "Arrangement"),
  accessrestrict: t("access_conditions", "Access restrictions"),
  userestrict: t("reproduction_conditions", "Use restrictions"),
  phystech: t("physical_characteristics", "Physical characteristics"),
  otherfindaid: t("finding_aids", "Other finding aids"),
  originalsloc: t("originals_location", "Location of originals"),
  altformavail: t("copies_location", "Alternative form available"),
  relatedmaterial: t("related_materials", "Related material"),
  separatedmaterial: t("separated_material", "Separated material"),
  bibliography: t("publication_note", "Bibliography"),
  odd: t("notes", ""),
  note: t("notes", ""),
  didnote: t("notes", ""),
  processinfo: t("archivist_note", "Processing information"),
  prefercite: t("preferred_citation", "Preferred citation"),
  legalstatus: t("legal_status", "Legal status"),
  materialspec: t("material_specifics", "Material specific details"),
  fileplan: t("file_plan", "File plan"),
  // Internal column: the build leaves it out unless site.yml has publish_locations: yes.
  physloc: t("location", "Physical location"),
};
/** EAD3 processinfo/@localtype values that have a column of their own. */
export const EAD_PROCESSINFO_TYPES: Record<string, Target> = {
  rules: t("rules_conventions", "Rules or conventions"),
  description_dates: t("description_dates", "Dates of description"),
};
/** Containers (2002 <container type label>, EAD3 <container localtype>) are joined into one cell. */
export const CONTAINER_TARGET: Target = t("container", "Container");
/** Elements of physdesc that are not an extent. */
export const PHYSDESC_TEXT: Record<string, Target> = {
  dimensions: t("dimensions", "Dimensions"),
  physfacet: t("physical_facet", "Physical facet"),
};

/** Elements that are read specially (not by the text table); others found in a component are counted as left out. */
export const EAD_STRUCTURAL = new Set([
  "did", "dsc", "controlaccess", "descgrp", "c", "unitid", "unittitle", "unitdate", "unitdatestructured", "physdesc",
  "physdescstructured", "physdescset", "origination", "langmaterial", "dao", "daoset", "daogrp", "container", "repository",
]);
for (let i = 1; i <= 12; i++) EAD_STRUCTURAL.add(`c${String(i).padStart(2, "0")}`);

/** EAD level -> a level of records.csv. `null` means "decide from the position" (see mapLevel in import-ead.ts). */
export const EAD_LEVELS: Record<string, string | null> = {
  fonds: "fonds", collection: "collection", subfonds: "subfonds", series: "series", subseries: "subseries", file: "file", item: "item",
  recordgrp: "fonds", subgrp: "subfonds", class: "series", otherlevel: null,
};
/** Words of an otherlevel="..." text that name a supported level. */
export const OTHERLEVEL_WORDS: Record<string, string> = {
  fonds: "fonds", collection: "collection", subfonds: "subfonds", series: "series", subseries: "subseries", file: "file", item: "item",
  folder: "file", box: "file", volume: "file", document: "item", piece: "item", subgroup: "subfonds", group: "fonds",
};

/** Agent elements of EAD and the kind they mean ("" = unknown: the site's agent_kind applies). */
export const EAD_NAME_ELEMENTS: Record<string, "person" | "corporate" | "family" | ""> = {
  persname: "person", corpname: "corporate", famname: "family", name: "",
};
/** Access points that become subjects. geogname is handled apart (a place with coordinates becomes `place`). */
export const EAD_SUBJECT_ELEMENTS = new Set(["subject", "genreform", "occupation", "function", "title", "geogname"]);

/** Role names (EAD role/relator, origination label, MARC $e/$4) that mean one of the built-in roles. */
export const ROLE_ALIASES: Record<string, "creator" | "subject" | "source"> = {
  creator: "creator", cre: "creator", author: "creator", aut: "creator", "originator": "creator", org: "creator",
  source: "source", "former owner": "source", fmo: "source", donor: "source", dnr: "source", seller: "source", sll: "source",
  subject: "subject",
};

/** MARC fields that hold text. `sub` = subfields used, in the order written ("" = all letters except u, 5, 6, 8). */
export interface MarcTarget extends Target {
  sub?: string;
}
const m = (column: string, label: string, sub = "", keepLabel = false): MarcTarget => ({ column, label, sub, keepLabel });
export const MARC_TEXT_FIELDS: Record<string, MarcTarget> = {
  "351": m("arrangement", "Organization and arrangement", "ab"),
  "500": m("notes", "", "a"),
  "504": m("publication_note", "Bibliography", "a"),
  "506": m("access_conditions", "Restrictions on access", "abcd"),
  "510": m("publication_note", "Citation", "abc"),
  "520": m("scope_content", "Summary", "ab"),
  "522": m("notes", "Geographic coverage", "a", true),
  "524": m("preferred_citation", "Preferred citation", "a"),
  "530": m("copies_location", "Additional physical form", "abc"),
  "534": m("originals_location", "Original version", "pabcnt"),
  "538": m("physical_characteristics", "System details", "a"),
  "540": m("reproduction_conditions", "Terms governing use", "abcd"),
  "541": m("acquisition_source", "Immediate source of acquisition", "abcdefhno"),
  "542": m("notes", "Copyright status", "", true),
  "544": m("related_materials", "Related materials", "nabcde"),
  "545": m("admin_history", "Biographical or historical data", "ab"),
  "546": m("language_note", "Language note", "ab"),
  "555": m("finding_aids", "Finding aids", "abcd"),
  "561": m("custodial_history", "Ownership and custodial history", "a"),
  "581": m("publication_note", "Publications", "a"),
  "583": m("appraisal", "Action note", "a"),
  "584": m("accruals", "Accumulation and frequency of use", "a"),
  "585": m("notes", "Exhibitions", "a", true),
  "340": m("physical_characteristics", "Physical medium", "abc"),
};
/** MARC 535 by first indicator: 1 holder of originals, 2 holder of duplicates. */
export const MARC_535 = { "2": m("copies_location", "Location of copies", "abcdg"), "*": m("originals_location", "Location of originals", "abcdg") };
/** Other 5XX fields are notes with the tag as label. */
export const MARC_NOTE_RANGE = /^5\d\d$/;

/** MARC name fields: tag -> kind and role ("*" = from $e / $4, else subject). */
export const MARC_NAME_FIELDS: Record<string, { kind: "person" | "corporate" | "family"; role: "creator" | "subject" | "*" }> = {
  "100": { kind: "person", role: "creator" },
  "110": { kind: "corporate", role: "creator" },
  "111": { kind: "corporate", role: "creator" },
  "600": { kind: "person", role: "subject" },
  "610": { kind: "corporate", role: "subject" },
  "611": { kind: "corporate", role: "subject" },
  "700": { kind: "person", role: "*" },
  "710": { kind: "corporate", role: "*" },
  "711": { kind: "corporate", role: "*" },
};
/** MARC subject fields (650 topical, 651 place, ...). */
export const MARC_SUBJECT_FIELDS = new Set(["630", "647", "648", "650", "651", "653", "654", "655", "656", "657", "658"]);
/** Level words of 351 $c. */
export const MARC_LEVEL_WORDS: Record<string, string> = {
  fonds: "fonds", collection: "collection", subfonds: "subfonds", series: "series", subseries: "subseries", file: "file", item: "item",
  "record group": "fonds", "subgroup": "subfonds", class: "series",
};
