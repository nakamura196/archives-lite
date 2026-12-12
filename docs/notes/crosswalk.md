# Crosswalk: ISAD(G) ↔ records.csv ↔ EAD3 ↔ ArchivesSpace ↔ AtoM ↔ RiC-O

## 2026-12-10

Why: a reviewer may say that a CSV entry point is a home-made format with too little metadata. The answer is to make
records.csv a faithful carrier of ISAD(G): every one of the 26 elements has a column, and each column has a
documented place in the standard formats that archives-lite writes or reads.

Sources checked (not from memory):
- AtoM: header of `lib/task/import/example/isad/example_information_objects_isad.csv`, artefactual/atom branch qa/2.x,
  commit 69a949d (2025-03-04), 56 columns. The AtoM ISAD view (`plugins/sfIsadPlugin/.../indexSuccess.php`) shows
  "Sources" and "Archivist's note" as two fields of the control area.
- ArchivesSpace: `frontend/public/bulk_import_templates/bulk_import_template.csv` and
  `backend/app/lib/bulk_import/{import_archival_objects,bulk_import_mixins,notes_handler}.rb` at tag v4.2.1
  (latest release; 187 columns). `main` (v5.0.0-RC1, commit 298ef15) has 200 columns: dates renamed `begin_1`...,
  file versions renamed `file_version_*_<n>`. The exporter targets v4.2.1; the columns it writes are the same in both
  except the date columns. Note types: `note_multipart_type` / `note_singlepart_type` enumerations in
  `common/db/migrations/001_create_base_schema.rb` (v4.2.1).
- EAD3: the output validates against `ead3.xsd` of SAA-SDT/EAD3 (xmllint, fixture and a synthetic case).
- RiC-O: `ead2rico.xslt` of rico-converter 3.0.0 and RiC-O_1-1.rdf (domains checked); see rico-mapping.md, C10–C11.

### The table

`—` = no place in that format. "AS" = ArchivesSpace v4.2.1 bulk import spreadsheet. AtoM names are accepted as
column aliases in records.csv (lower/upper case does not matter).

| ISAD(G) | records.csv | EAD3 | AS bulk column | AtoM CSV column | RiC-O 1.1 |
|---|---|---|---|---|---|
| 3.1.1 Reference code(s) | `identifier` (`id` = row key) | `did/unitid` | `unit_id` | `identifier` (`legacyId` → `id`) | `rico:identifier` (RecordResource and Instantiation, C1) |
| 3.1.2 Title | `title` | `did/unittitle` | `title` | `title` | `rico:title`, `rdfs:label` |
| 3.1.3 Date(s) | `date`, `date_begin`, `date_end` | `did/unitdate` (`@normal`) | `dates_label`=creation, `begin`, `end`, `date_type`, `expression` (`_2`, ... for further ranges) | `eventDates`, `eventStartDates`, `eventEndDates` (first event) | `rico:date`, `rico:beginningDate`, `rico:endDate` |
| 3.1.4 Level of description | `level` | `@level` | `level` | `levelOfDescription` | class + `rico:hasRecordSetType` |
| 3.1.5 Extent and medium | `extent` | `did/physdesc` | `portion`, `number`, `extent_type` ("3 箱"; `_2`, ... for further extents), else `n_physdesc` | `extentAndMedium` | `rico:instantiationExtent` (Instantiation) |
| 3.2.1 Name of creator(s) | `creator` (agents) + `creator_note` (as written) | `did/origination` | `*_agent_header_n` role creator; `creator_note` → `n_odd` labelled 作成者 | `eventActors` | `rico:hasOrganicProvenance`; `creator_note` → `rico:history` |
| 3.2.2 Administrative / biographical history | `admin_history` (also agents.csv `description`) | `bioghist` | `n_bioghist` | — (on the authority record; `eventActorHistories` ignored) | — (agent `description` → `rico:history` of the agent) |
| 3.2.3 Archival history | `custodial_history` | `custodhist` | `n_custodhist` | `archivalHistory` | `rico:history` (Instantiation) |
| 3.2.4 Immediate source of acquisition or transfer | `acquisition_source`; agent role `source` | `acqinfo` | `n_acqinfo`; role source | `acquisition` | `rico:history` (Instantiation); source agent → `rico:hasOrHadHolder` (C6) |
| 3.3.1 Scope and content | `scope_content` | `scopecontent` | `n_scopecontent` | `scopeAndContent` | `rico:scopeAndContent` |
| 3.3.2 Appraisal, destruction and scheduling | `appraisal` | `appraisal` | `n_appraisal` | `appraisal` | `rico:history` (Instantiation) |
| 3.3.3 Accruals | `accruals` | `accruals` | `n_accruals` | `accruals` | `rico:accruals` (RecordSet only: its domain) |
| 3.3.4 System of arrangement | `arrangement` | `arrangement` | `n_arrangement` | `arrangement` | `rico:structure` |
| 3.4.1 Conditions governing access | `access_conditions` | `accessrestrict` | `n_accessrestrict` | `accessConditions` | `rico:conditionsOfAccess` |
| 3.4.2 Conditions governing reproduction | `reproduction_conditions` | `userestrict` | `n_userestrict` | `reproductionConditions` | `rico:conditionsOfUse` |
| 3.4.3 Language / scripts of material | `language` (ISO 639 codes, `;`), `language_note` | `did/langmaterial/language@langcode` (639-2/B), note in `descriptivenote` | `l_lang`, `l_lang_2`, …; `n_langmaterial` | `language` (`\|`), `languageNote` (`script` ignored) | `rico:hasOrHadLanguage` (Record) / `…AllMembersWithLanguage` / `…SomeMembersWithLanguage` (RecordSet) → `rico:Language`, `owl:sameAs` id.loc.gov; note: — |
| 3.4.4 Physical characteristics and technical requirements | `physical_characteristics` | `phystech` | `n_phystech` | `physicalCharacteristics` | `rico:physicalCharacteristicsNote` (Instantiation) |
| 3.4.5 Finding aids | `finding_aids` | `otherfindaid` | `n_otherfindaid` | `findingAids` | `rico:generalDescription` |
| 3.5.1 Existence and location of originals | `originals_location` | `originalsloc` | `n_originalsloc` | `locationOfOriginals` | `rico:generalDescription` (C10) |
| 3.5.2 Existence and location of copies | `copies_location` | `altformavail` | `n_altformavail` | `locationOfCopies` | `rico:generalDescription` |
| 3.5.3 Related units of description | `related_materials` | `relatedmaterial` | `n_relatedmaterial` | `relatedUnitsOfDescription` | `rico:generalDescription` |
| 3.5.4 Publication note | `publication_note` | `bibliography` | `n_bibliography` | `publicationNote` | `rico:generalDescription` |
| 3.6.1 Note | `notes` | `odd` | `n_odd` | `generalNote` | `rico:generalDescription` (C2) |
| 3.7.1 Archivist's note | `archivist_note` | `processinfo` | `n_processinfo` | `archivistNote` + `sources` (joined) | `rico:history` (Instantiation) |
| 3.7.2 Rules or conventions | `rules_conventions` | root: `control/conventiondeclaration/citation`; components: `processinfo[@localtype=rules]` | in `n_processinfo` ("Rules or conventions: …") | `rules` | — (belongs to a finding-aid record, C4 not done) |
| 3.7.3 Date(s) of descriptions | `description_dates` | root: `maintenanceevent` (created, text); components: `processinfo[@localtype=description_dates]` | in `n_processinfo` | `revisionHistory` | — (same) |
| (access point) subjects | `subjects` (subjects.csv) | `controlaccess/subject` | `subject_n_term/type/source` | `subjectAccessPoints` | `rico:hasOrHadSubject` → `rico:Concept` (C7) |
| (access point) names as subject | agent role `subject` | `controlaccess/persname` … | role subject | `nameAccessPoints` | `rico:hasOrHadSubject` |
| (access point) place, map | `place`, `latitude`, `longitude` | `controlaccess/geogname` + `geographiccoordinates@coordinatesystem=WGS84` ("lat,lon") | geographic subject (coordinates lost) | `placeAccessPoints` | `rico:isAssociatedWithPlace` → `rico:Place` → `rico:PhysicalLocation` → `rico:Coordinates` (`rico:latitude`, `rico:longitude`), C11 |
| (digital object) | `image`, `iiif_info`, `iiif_manifest`, files.csv | — | not written | `digitalObjectURI`, `digitalObjectPath` | digital Instantiation (daogrp) |
| (publication) | `published` | only published rows are exported | `publish` | `publicationStatus` (Published / Draft) | only published |
| (sort reading) | agents.csv / subjects.csv `sort_name` | — | — | — | — |

ISAD(G) has 26 elements; all 26 have a column. The 15 added today are optional: empty cells give no key in
export.json, nothing on the record page, nothing in EAD3/RiC-O, so sites built before look the same.
They are not in D1 or the admin app yet (a CSV-only feature for now; `EDITABLE_FIELDS` is unchanged).

### AtoM aliases: what is read how

- `|` lists in eventActors, nameAccessPoints, subjectAccessPoints, digitalObjectURI/Path, language become `;` lists;
  in generalNote, publicationNote, archivistNote they become paragraphs; in placeAccessPoints "; ".
- Events: only the first event of eventDates / eventStartDates / eventEndDates is read (AtoM's `2016-00-00` → `2016`);
  all eventActors are read as creators, whatever their eventTypes.
- `NULL` cells are empty. `publicationStatus` Draft = not published.
- Accepted and ignored with one warning: qubitParentSlug, accessionNumber, repository, script, genreAccessPoints,
  descriptionIdentifier, institutionIdentifier, descriptionStatus, levelOfDetail, languageOfDescription,
  scriptOfDescription, physicalObjectName/Location/Type, alternativeIdentifiers(+Labels), eventTypes,
  eventActorHistories, culture.
- Language codes: AtoM writes ISO 639-1 (`en`). Both 2- and 3-letter codes are accepted; EAD3, ArchivesSpace and RiC-O
  get 639-2/B through a table of 35 common languages; other 2-letter codes pass through unchanged (ArchivesSpace would
  reject them).
- Test: fictional rows under AtoM's real header, `samples/fixture/atom/records.csv` (AtoM's own example rows are not
  copied: AGPL project).
- Not covered: AtoM's RAD/DACS templates, its authority-record and accession CSVs.

### ArchivesSpace bulk spreadsheet (`exportToAspaceBulk`, `build-from-csv.mjs --aspace-bulk FILE`)

- Limit: the spreadsheet adds archival objects under an existing resource. The collection's own record is not a row;
  it must exist in ArchivesSpace (matched by EAD ID = the root's identifier, or `--aspace-ead` / `--aspace-uri`).
  Its own description (fonds-level notes) is not transferred. One collection per file (`--aspace-root N`).
- Only the columns used are written (the reader finds the header by "ArchivesSpace field code" in the first cell and
  looks columns up by code); a second, human-readable header row is added as in the template.
- Slots: the template has people 5, families 2, corporate 3, subjects 2. When a row needs more, extra slot columns
  are added (`people_agent_header_6`…): v4.2.1 `process_agents` loops until an empty slot, `process_subjects` reads
  1..10. Beyond 10 subjects per row: left out and counted. The count of rows/links over the template slots is
  reported. Measured: fixture 0 rows over.
- One note column per type per row, so creator_note + notes share `n_odd`; 3.7.1–3.7.3 share `n_processinfo`;
  coordinates are dropped; site-specific roles (photographer) become role creator. Each case is counted in the output.
- Note text is XML-escaped (ArchivesSpace checks notes as XML).
- Extents "3 箱" become number 3 + type 箱; ArchivesSpace adds a new type to its controlled list only if that list is
  editable. Other extent text becomes `n_physdesc`.
- Not written: digital objects, containers/top containers, accessions.
- Not tried against a running ArchivesSpace yet (the local 4.2.1 at localhost:8090 is the next check).
- Import direction (spreadsheet → our CSV): not done.

### Out of scope, on purpose

Physical locations and containers (top containers, shelves, barcodes), accessions, events of collection management,
user accounts and roles. These are collection management, not description: ISAD(G) does not cover them, and they
change daily inside a holding institution's own system (ArchivesSpace, AtoM). archives-lite publishes descriptions;
the reference code (3.1.1) and the source agent (3.2.4) are the link back to that system.

## 2026-12-11: MARCXML

What: `/marc/<collection id>.xml`, one MARC 21 record per collection (`packages/core/src/marc.ts`). The column-to-field
table is in the docs (data/crosswalk.md).

- Source for the choice of fields: ArchivesSpace `backend/app/exporters/models/marc21.rb` (main, read 2026-12-11). It also
  exports the resource only, not the components.
- Different from ArchivesSpace on purpose: no punctuation added to names and titles (Japanese names, and the text stays as
  written); related materials in 544 $n (note), not $d (title); creator_note in 720 (uncontrolled name); no "Processing
  Information:" style prefixes in 500.
- Rejected: one record per component (tens of thousands of records without their context; EAD3 carries the hierarchy);
  coordinates in 034 (needs a scale category and has its own number format; little use for a collection).
- Checked: the 2 fixture and 4 demo collections validate against the Library of Congress MARC21slim.xsd; leader 24 and 008
  40 characters (the schema does not check the meaning of the codes).
- Not checked: loading into a library system; kana readings (880) are not written.

## 2026-12-11: containers, locations and the remaining EAD note types (CSV builds)

What: three optional columns `container`, `container_barcode`, `location`, and eight optional note columns `abstract`,
`dimensions`, `physical_facet`, `material_specifics`, `legal_status`, `preferred_citation`, `separated_material`,
`file_plan` (all in `RECORD_OPTIONAL_COLUMNS`, absent when empty, like the ISAD extras; no D1/admin change). This
supersedes the "Out of scope" paragraph above for the plain-text part: what a description may carry is the text of where
the unit is boxed; container management (top containers, profiles, location records, instances) stays out of scope.

Containers and locations
- `container` is public. `location` and `container_barcode` are internal information in most archives, so they are read
  but dropped in `csvToExport` unless site.yml has `publish_locations: yes` (default no). Dropping at that one place keeps
  them out of export.json, `/json/<id>.json`, the search index (which uses only named fields anyway), EAD3, MARCXML, RiC-O
  and the ArchivesSpace sheet, which all read export.json. One leak was outside: `download/records.csv` is the source
  table's rows, not export.json. `build-from-csv.mjs` now removes the columns from that copy (`internalColumnIndexes`
  matches any accepted spelling, including the AtoM names). A warning says how many values were left out.
- Verified by grep: a fixture copy with `location`/`container_barcode` filled (values `SHELFSECRET-n`, `BCSECRET-n`)
  built with `npm run build:site`: 128 files, no match in the site, `export.json` or `download/*.csv`; with
  `publish_locations: yes` the values appear in EAD3, the record pages and the CSV copy.
- Inventory: `/collections/<id>/containers/`, one page per collection that has a container (records listed under each
  of their containers, `Intl.Collator` numeric order). One page is not paged; a collection of tens of thousands of boxed
  records would give a large page (rejected for now: paging would need a rule on where a container is cut). Counted in
  `estimatedFilesWithLeafPages` (+1 per such collection). Not in the sitemap.
- EAD3: `<container>` and `<physloc>` in `<did>` (the `did` content is a free-order choice, so no order problem).
  `localtype` is set only when the text starts with a known English container word and a number (`Box 3`, `Folder 12`);
  `箱3` gets none (a Japanese word list would guess). The n-th barcode becomes `containerid` of the n-th container
  (`container` has `containerid` and `localtype` in the XSD).
- MARCXML: container as 500 `Container: ...`, location as 852 `$c`. RiC-O: container as a general description,
  location as a history note on the description's instantiation (both only when present).
- AtoM `physicalObjectName` / `physicalObjectLocation` are now read as `container` / `location` (a `|` list becomes
  `;` / "; "); `physicalObjectType` stays ignored (no column for it). This reverses the earlier "ignored" decision
  (list above) for two of the three columns, because the mapping is exact. They obey the same switch.
- Rejected: one `publish_*` switch per column (the two columns are internal for the same reason); stripping at output
  time in each generator (easy to miss one, as the download copy shows); writing `location` always but marking it
  `audience="internal"` in EAD3 (the file is still public).

Notes
- Compared with ArchivesSpace's note types (multipart: accessrestrict, accruals, acqinfo, altformavail, appraisal,
  arrangement, bibliography, bioghist, custodhist, dimensions, fileplan, index, legalstatus, odd, originalsloc,
  otherfindaid, phystech, prefercite, processinfo, relatedmaterial, scopecontent, separatedmaterial, userestrict;
  single part: abstract, langmaterial, materialspec, physdesc, physfacet, physloc). Already covered before today: all of
  those except abstract, dimensions, fileplan, index, legalstatus, materialspec, physfacet, physloc, prefercite,
  separatedmaterial. `physloc` is `location`; `index` is not covered (EAD3 `<index>` requires `<indexentry>` items, so
  plain text would not validate; write such text in `notes`). `bibliography` stays the single `publication_note`.
- EAD3 places: `abstract`, `materialspec` in `<did>`; `legalstatus`, `prefercite`, `fileplan`, `separatedmaterial` as
  notes after the ISAD ones they sit next to. `physfacet` and `dimensions` exist in EAD3 only inside
  `<physdescstructured>` (needs `quantity`, `unittype`, a type); free text cannot fill it, so both are
  `<physdesc localtype="dimensions|physfacet">`, which validates.
- The ArchivesSpace sheet gets `n_abstract`, `n_dimensions`, `n_physfacet`, `n_materialspec`, `n_legalstatus`,
  `n_prefercite`, `n_separatedmaterial`, `n_fileplan`, `n_physloc` from these columns. The column names were taken from
  the ArchivesSpace note type names and not checked against the v4.2.1 template file (not available here): to confirm
  when the sheet is first tried against a running ArchivesSpace. Containers are not written to the sheet (the template's
  container columns need top-container and location handling).
- Checked: EAD3 of a fixture copy with every new column filled validates against the official EAD3 XSD
  (SAA-SDT/EAD3 `ead3.xsd`, `xmllint --schema`), with and without `publish_locations`; the MARCXML validates against
  the Library of Congress `MARC21slim.xsd`.
- Not checked: that RiC-O terms used for the notes match what rico-converter does (not compared; the terms are in
  the RiC-O 1.1 file, checked by `rico.test.ts`); Japanese container words in `localtype`.

## 2026-12-11: MODS and METS

What: `/mods/<collection id>.xml` (a modsCollection, MODS 3.8) and `/mets/<collection id>.xml` (METS 1.12.1), only for
collections with at least one public file (`packages/core/src/mods.ts`, `mets.ts`; pages `mods/[id].xml.ts`,
`mets/[id].xml.ts`). The element-by-element table is in the docs (data/crosswalk.md).

- Source: ArchivesSpace `backend/app/exporters/serializers/mods.rb`, `mets.rb` and `models/mods.rb`, `models/mets.rb`
  (main, read 2026-12-11). They export one digital object with its components; here the unit is a record of the
  description that has files.
- Different from ArchivesSpace on purpose: dates inside `originInfo` (it writes `dateCreated` directly under `mods`, which
  the schema rejects); `accessCondition` types of the MODS registry ("restriction on access", "use and reproduction")
  instead of `restrictionOnAccess`; relator code next to the role text; the parent as `relatedItem type="host"` (it nests
  children as "constituent"); version 3.8 (it writes 3.4); METS with Dublin Core in the dmdSec (it uses MODS by default);
  dmdSec only for records with files; no empty `amdSec`, no physical structMap; `SIZE` and `MIMETYPE` on every file.
- Why Dublin Core in METS: the same records are in the MODS file with their full detail; a flat record keeps METS to about
  two thirds of the MODS size on the NAJ sample (METS 24.1 MB, MODS 36.2 MB for the biggest collection, both before the cut). Rejected: MODS in METS (the same text twice); an option to
  choose (one more setting to document and test, no request for it).
- Rejected: one file for each record (Workers Assets takes 20,000 files per deployment, and a collection can have 18,000
  records with files); one file for each collection without a limit.
- A finding while checking: the first version wrote 36.2 MB of MODS for the biggest collection of the NAJ sample (18,760
  records with files), over the 25 MiB limit of a Workers Assets file. A file above 20 MB is now cut in parts
  (`<id>.xml`, `<id>-2.xml`, ...), each a complete modsCollection or METS with the levels above its records; the estimate
  of the number of files counts the parts (`digitalExportFiles` in apps/public/src/lib/data.ts).
- Also found: the estimate of files (`estimatedFilesWithLeafPages`) counted 3 files for each collection, but a collection has
  four exports (EAD3, MARCXML, JSON, RiC-O) since MARCXML was added; it is 4 now, plus MODS and METS where there are files.
- Checked: the fixture (1 collection with files, 1 without: no file for the second) and the NAJ sample (4 collections) validate
  with xmllint against the Library of Congress mods-3-8.xsd and mets.xsd (with xlink.xsd). Largest file: 19,999,074 bytes
  (MODS part 1 of the biggest collection; the whole would have been 35.7 MB). The DC inside METS is not validated: the schema
  lets xmlData hold any content (processContents lax) and no DC schema is named.
- Not checked: loading into a repository system (Islandora, Fedora, a METS viewer); roleTerm text of site-defined roles has no
  authority; MODS dates that are not W3CDTF are written without `encoding`; the `typeOfResource` is guessed from MIME types
  (or from the file extension for images and PDF).

## 2026-12-11: after merging containers, the XML importer and MODS/METS

- Correction to the container entry above: `;` now separates different containers and `,` the levels of one container
  (`Box 3, Folder 12`). With `Box 3; Folder 12` the inventory put the "Folder 1" of every box under one heading.
  EAD3 writes one `<container>` per level; the barcode goes on the first (outermost) level.
- The importer's table points at the new columns (abstract, separated_material, preferred_citation, legal_status,
  material_specifics, file_plan, dimensions, physical_facet, container, location) instead of `notes`. A container type
  that repeats in one component starts a new container (`box 1, folder 2; box 3`).
- MODS writes `preferred_citation` as a note of that type.

## 2026-12-11: ArchivesSpace note columns checked against v4.2.1

- Correction to the container entry above ("not checked against the v4.2.1 template file"): now checked, by comparing every
  note type in `aspace-bulk.ts` with the codes in `bulk_import_template.csv` at tag v4.2.1. No name was wrong.
- Of the 9 new columns, 6 are in the template: `n_abstract`, `n_dimensions`, `n_physfacet`, `n_physloc`, `n_prefercite`,
  `n_separatedmaterial`. `n_materialspec`, `n_legalstatus` and `n_fileplan` are not.
- Of the older columns, 7 are not in the template either: `n_accruals`, `n_altformavail`, `n_appraisal`, `n_bibliography`,
  `n_originalsloc`, `n_otherfindaid`, `n_phystech`.
- These 10 are kept. The reader takes every column that starts with `n_` (`handle_notes` in `bulk_import_mixins.rb`) and
  accepts the type if it is in the `note_singlepart_type` or `note_multipart_type` list, or is `bibliography`
  (`notes_handler.rb`). All 10 are (lists: `common/db/migrations/001_create_base_schema.rb`).
- Found on the way, not changed: the template has two date groups and two extent groups (`begin_2`, `number_2`, ...), and
  the reader loops over further ones. `aspace-bulk.ts` writes one of each and says the sheet has only one, which is wrong.
- Not checked: loading the file into a running ArchivesSpace (this was a reading of the template and the source).

## 2026-12-11: several dates and extents in the ArchivesSpace sheet

- Correction to the entry above ("`aspace-bulk.ts` writes one of each"): it now writes one group for each date range and
  each numbered extent (`begin`, `begin_2`, ...; `number`, `number_2`, ...). The two messages saying that the sheet has one
  date or one extent per row are gone.
- Source, read again at tag v4.2.1: the template has `dates_label`, `begin`, `end`, `date_type`, `expression`,
  `date_certainty` and `portion`, `number`, `extent_type`, `container_summary`, `physical_details`, `dimensions`, each also
  with `_2`. `create_dates` and `process_extents` (`import_archival_objects.rb`) go on to `_3`, `_4`, ... and stop at the
  first empty group, so groups are numbered without a gap. Rows with more than two are counted in the output.
- Date text: the rule of the EAD3 export. As many `;`-separated parts as ranges: one part each. Otherwise the text is a
  date of its own, first, with type `inclusive`. Rejected: the whole text on the first range (it would describe the wrong
  range).
- Extents: every `<number> <type>` becomes an extent and only the others go to `n_physdesc`. Before, one first extent
  without a number sent all of them to the note. Portion stays `part` when there are several.
- The `main` branch (v5.0.0-RC1) renames the first date group to `begin_1`; the export still targets v4.2.1.
- Checked: unit tests only. Not checked: loading the file into a running ArchivesSpace.

## 2026-12-11: the sheet loaded into a running ArchivesSpace 4.2.1

- Correction to the entries above ("Not checked: loading the file into a running ArchivesSpace"): now done, on a local v4.2.1
  (Docker, interface language Japanese).
- How: a fictional CSV of 4 rows (a fonds, a series with an item below it, a file), through `build-from-csv.mjs --aspace-bulk`;
  a resource with the same EAD ID made through the API; then a `bulk_import_job` (`jobs_with_files`), first validate only,
  then real. Saved records were read back through the API. The staff form was not used; it is expected to make the same job.
- Arrived as written: 3 of 3 records, the levels and the parent, two dates (with the text shared out), three dates (text apart
  + two ranges, so `begin_3` is read), `jpn` and `eng`, one person (creator), a topical and a geographic subject, 13 note types
  including the 10 that are not in the template. The byte order mark at the start of the file does no harm.
- Extents: `3 箱` was refused (`extent_extent_type: '箱'` is not a valid value). The record was created without that extent; the
  other extents of the row were kept. The error is only in the job log, and the job ends as `completed`. Validate only
  reports the same error.
- Cause: the reader adds missing values only for `instance_instance_type` and `container_type` (`CREATE_NEW_VALUES_FOR` in
  `cv_list.rb`), whether the list is editable or not. The docs said that an editable list takes a new type: wrong, corrected.
- After adding 箱 to the list (`/config/enumerations/14`), the same sheet under a second resource gave no error, and
  `3 箱` was saved, also together with two other extents (`number_3` is read).
- Not expected: `12 冊` was saved as `volumes`. The reader also matches the label in the interface language
  (`CvList#renew`), and this instance has a local translation with 冊 for `volumes`. The Japanese file shipped with v4.2.1 has
  ボリューム, so there 冊 should be refused like 箱 (not tried).
- `&` and `<` in a note are saved as entities (`A &amp; B &lt;C&gt;`), as intended; how the staff and public pages show them was
  not looked at.
- Not checked: more than 3 rows, families, corporate bodies, extra agent or subject columns, existing agents with the same name.

## 2026-12-11: XML exports open in the browser

- The EAD3, MARCXML, MODS and METS links of a record page had the `download` attribute, so a click saved the file. It is
  removed: the files are `application/xml`, which browsers show. RiC-O keeps it: browsers download `text/turtle` anyway.

## 2026-12-11: --aspace-bulk names the extent types to add first

- The output now lists the extent types of the rows that are not in the default list of v4.2.1, with the number of extents,
  most frequent first, at most 20. Before, the loss was visible only in the job log after the import.
- The default list has 12 values: cassettes, cubic_feet, gigabytes, leaves, linear_feet, megabytes, photographic_prints,
  photographic_slides, reels, sheets, terabytes, volumes. Source: `001_create_base_schema.rb` at tag v4.2.1; a search of all
  files in `common/db/migrations` found no later change. The locale files also have a label for `files`, but it is not a value.
- Labels are not treated as known: `Volumes` is accepted only under an English interface, and 冊 only with a local
  translation. The message says that a label also matches. Rejected: counting the shipped English and Japanese labels as
  known, because the sheet does not know the interface language and a loss would go unannounced.
- Limit: the tool does not ask the running ArchivesSpace, so types already added there are still named.
- Checked with unit tests and the fixture; not loaded into ArchivesSpace again (the sheet itself is unchanged).

## 2026-12-11: RiC-O (Turtle) opens in the browser too

- Asked by the user after the XML links. `public/turtle.js` fetches the file on a plain click and shows it as `text/plain`
  through a blob URL in the same tab. The `.ttl` file keeps its media type, `text/turtle`.
- Rejected: serving `.ttl` as `text/plain` with a `_headers` file. RDF tools may choose a parser by media type, and GitHub
  Pages has no `_headers`. Rejected: one HTML page per collection; it adds files under the 20,000 limit.
- Limits: the address shown is a `blob:` URL, so it cannot be shared or reloaded; copy the link itself for that. Without
  JavaScript, or with a modifier key (new tab), the browser downloads the file as before.

## 2026-12-11: `bibliography` and `index` as list notes

What
- Two optional record columns, `bibliography` and `index`. Both hold one entry per line of the cell. `bibliography`: free text per
  line. `index`: `term | reference; reference`, split at the last unescaped `|` (`\|` for a literal one); a line without `|` is a term
  with no reference. Code: `packages/core/src/notes-list.ts`; the same file writes the line (`formatIndexLine`) for the importers.
- Record page, finding aid: a list (component `NoteList.astro`; the index shows the references beside the term). Search index: the text.
  EAD3: `<bibliography><bibref>` per line, and `<index><indexentry><name><part>term</part></name>` with one `<ref>` or a `<ptrgrp>`
  of `<ref>` for several references. Validates against `ead3.xsd` (xmllint; the schema kept outside the repository).
- ArchivesSpace sheet: the v4.2.1 template has no `n_index` and no `n_bibliography` column. The bibliography goes into the
  `n_bibliography` column that `publication_note` already uses (the reader accepts the type, see the 2026-12-11 entry above), so no
  new column appears; the index is not written and the build reports the number of rows. Not loaded into a running ArchivesSpace.

Why one line per entry
- The cell already uses `;` for several values (agents, subjects, images, extents, containers), but `;` appears inside titles and
  references and the existing cells have no escape. A line break inside a cell is what Excel and Google Sheets write with
  Alt+Enter / Ctrl+Enter, the parser already keeps (`text()` in convert.ts keeps line breaks), and nobody types it in a title.
  The only delimiter left is between the term and the reference of an index line.
- `|` is what AtoM uses to separate repeated values, so people who know that CSV may expect it. A tab would be what copying two
  spreadsheet columns gives, but cannot be typed in a cell.

Rejected
- A separate `index.csv` with one row per entry (record, term, reference): the most exact form, and it would allow a link from a
  term to a record, but it is a new file type, a new join and a new error class for the smallest need. Reconsider if index links
  to records are wanted.
- Packing the index into `;`-separated cells (`term:ref;term:ref`): needs an escape that the other columns do not have.
- Writing the index into `notes`: the earlier answer (this file, "`index` is not covered"); it cannot validate as `<index>` and is
  lost to a reader that wants entries.
- A kind of heading (person, subject, title) per index line: the line would need a third part. All terms are written as `<name>`;
  the importer reads `persname`, `corpname`, `subject`, `title`, ... and keeps only the text.

Limits
- A reference is text. It is not linked to a record, and `ptr`/`ref` targets in an imported EAD are not followed.
- Sub-entries of an imported `indexentry` become separate lines `term -- sub-term` (counted in the report).
- The ArchivesSpace sheet carries the bibliography as text of one note, not as ArchivesSpace bibliography items; the index is not carried.
- Layout was checked in the built HTML of both themes, not by eye in a browser.

For the EAD 2002 export (ead2002.ts)
- `bibliography`: `<bibliography><bibref>` per line (2002 allows `bibref` in `bibliography`, after an optional `head` and `p`).
- `index`: `<index><indexentry>` per line. In 2002 an entry is one access-point element followed by `<ref>` elements or a `<ptrgrp>`
  of `<ref>`. Write the term as the text of `<name>` (2002 has no `<part>`), and put each reference in its own `<ref>`. The importer
  reads that form back (tested with 2002 input: `persname`, `corpname`, `subject`, `name`, with `ref` and `ptrgrp`).
- Both need no change to the importer; both columns come from `record.bibliography` / `record.index` and `indexEntries()` /
  `bibliographyList()` in `notes-list.ts` give the lines.
