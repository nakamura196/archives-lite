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
| 3.1.3 Date(s) | `date`, `date_begin`, `date_end` | `did/unitdate` (`@normal`) | `dates_label`=creation, `begin`, `end`, `date_type`, `expression` | `eventDates`, `eventStartDates`, `eventEndDates` (first event) | `rico:date`, `rico:beginningDate`, `rico:endDate` |
| 3.1.4 Level of description | `level` | `@level` | `level` | `levelOfDescription` | class + `rico:hasRecordSetType` |
| 3.1.5 Extent and medium | `extent` | `did/physdesc` | `portion`, `number`, `extent_type` ("3 箱"), else `n_physdesc` | `extentAndMedium` | `rico:instantiationExtent` (Instantiation) |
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
