---
title: Standards crosswalk
description: How the columns of records.csv correspond to ISAD(G), EAD3, ArchivesSpace and AtoM, and how to make an ArchivesSpace bulk-import spreadsheet.
---

Every one of the 26 elements of ISAD(G) has a column in `records.csv`. The same columns are written into the EAD3 files of the site. This page shows where each column goes, and how to move the data to ArchivesSpace or AtoM.

An empty cell is simply left out: it shows nothing on the record page and writes nothing to EAD3.

## ISAD(G) and the columns

| ISAD(G) element | Column | EAD3 | AtoM CSV column |
|---|---|---|---|
| 3.1.1 Reference code | `identifier` (`id` is only the row key) | `unitid` | `identifier` |
| 3.1.2 Title | `title` | `unittitle` | `title` |
| 3.1.3 Date(s) | `date`, `date_begin`, `date_end` | `unitdate` | `eventDates`, `eventStartDates`, `eventEndDates` |
| 3.1.4 Level of description | `level` | `@level` | `levelOfDescription` |
| 3.1.5 Extent and medium | `extent` | `physdesc` | `extentAndMedium` |
| 3.2.1 Name of creator | `creator` (agents), `creator_note` | `origination` | `eventActors` |
| 3.2.2 Administrative or biographical history | `admin_history` | `bioghist` | not read |
| 3.2.3 Archival history | `custodial_history` | `custodhist` | `archivalHistory` |
| 3.2.4 Immediate source of acquisition | `acquisition_source`, agent role `source` | `acqinfo` | `acquisition` |
| 3.3.1 Scope and content | `scope_content` | `scopecontent` | `scopeAndContent` |
| 3.3.2 Appraisal, destruction and scheduling | `appraisal` | `appraisal` | `appraisal` |
| 3.3.3 Accruals | `accruals` | `accruals` | `accruals` |
| 3.3.4 System of arrangement | `arrangement` | `arrangement` | `arrangement` |
| 3.4.1 Conditions governing access | `access_conditions` | `accessrestrict` | `accessConditions` |
| 3.4.2 Conditions governing reproduction | `reproduction_conditions` | `userestrict` | `reproductionConditions` |
| 3.4.3 Language and scripts | `language`, `language_note` | `langmaterial` | `language`, `languageNote` |
| 3.4.4 Physical characteristics | `physical_characteristics` | `phystech` | `physicalCharacteristics` |
| 3.4.5 Finding aids | `finding_aids` | `otherfindaid` | `findingAids` |
| 3.5.1 Location of originals | `originals_location` | `originalsloc` | `locationOfOriginals` |
| 3.5.2 Location of copies | `copies_location` | `altformavail` | `locationOfCopies` |
| 3.5.3 Related units of description | `related_materials` | `relatedmaterial` | `relatedUnitsOfDescription` |
| 3.5.4 Publication note | `publication_note` | `bibliography` | `publicationNote` |
| 3.6.1 Note | `notes` | `odd` | `generalNote` |
| 3.7.1 Archivist's note | `archivist_note` | `processinfo` | `archivistNote` (and `sources`) |
| 3.7.2 Rules or conventions | `rules_conventions` | `conventiondeclaration` (top level), `processinfo` (lower levels) | `rules` |
| 3.7.3 Date(s) of descriptions | `description_dates` | `maintenanceevent` (top level), `processinfo` (lower levels) | `revisionHistory` |

Other columns:

| Column | EAD3 | AtoM CSV column |
|---|---|---|
| `subjects` | `controlaccess/subject` | `subjectAccessPoints` |
| agent role `subject` | `controlaccess/persname` and similar | `nameAccessPoints` |
| `place`, `latitude`, `longitude` | `controlaccess/geogname`, with the coordinates in WGS84 | `placeAccessPoints` (the coordinates are not read) |
| `published` | only published rows are written | `publicationStatus` |
| `container` (several: `;`) | `did/container` (`localtype` from `Box 3`, `Folder 12` and the like) | `physicalObjectName` |
| `container_barcode` | `containerid` of that container (only with `publish_locations`) | not read |
| `location` | `did/physloc` (only with `publish_locations`) | `physicalObjectLocation` |

Notes without an ISAD(G) number (plain text, and the ArchivesSpace note type they match):

| Column | EAD3 | ArchivesSpace |
|---|---|---|
| `abstract` | `did/abstract` | Abstract |
| `dimensions` | `did/physdesc` with `localtype="dimensions"` | Dimensions |
| `physical_facet` | `did/physdesc` with `localtype="physfacet"` | Physical Facet |
| `material_specifics` | `did/materialspec` | Material Specific Details |
| `legal_status` | `legalstatus` | Legal Status |
| `preferred_citation` | `prefercite` | Preferred Citation |
| `separated_material` | `separatedmaterial` | Separated Materials |
| `file_plan` | `fileplan` | File Plan |
| `bibliography` | `bibliography` with one `bibref` per line | Bibliography (see below) |
| `index` | `index` with one `indexentry` per line | Index (not in the spreadsheet) |

EAD3 has `physfacet` and `dimensions` only inside a structured physical description (`physdescstructured`), which needs a quantity and a unit. Free text cannot fill that, so both are written as `physdesc` with a `localtype`. 

The two list notes, `bibliography` and `index` (one entry per line, see [Columns](../columns/)), are written as `<bibliography><bibref>` and `<index><indexentry><name><part>term</part></name><ref>reference</ref></indexentry>`. The term goes in a `name` element, which EAD3 allows for any heading; several references are a `ptrgrp` of `ref` elements. `publication_note` stays a separate `<bibliography>` with paragraphs. In the ArchivesSpace sheet the bibliography joins the `n_bibliography` column that `publication_note` already uses (its reader accepts that note type); the v4.2.1 template has no index column, so the index is not written and the build says how many rows had one.

## EAD3

The site writes EAD3 for each collection, and the files validate against the EAD3 schema. A language code is written in the three-letter form that EAD3 expects (see below).

## EAD 2002

`/ead2002/<id>.xml` is the same finding aid for each collection in EAD 2002 (namespace `urn:isbn:1-931666-22-9`), which is what ArchivesSpace, AtoM and most older tools read. It is written with the EAD 2002 elements, not with the EAD3 names: `eadheader` instead of `control`, `physdesc/extent`, `container` with `type` (`Box 3` becomes type `Box` and text `3`; the levels of one container are tied with `parent`), `dao` with `xlink:href`, and `legalstatus` inside `accessrestrict`. The `eadid` is the identifier of the collection. The files validate against the Library of Congress schema (`ead.xsd`), and the sample files load into ArchivesSpace 4.2.1. Loading a collection a second time is refused there: it does not update the first one.

Where EAD 2002 has no element, the data goes here:

| Column | In EAD 2002 |
|---|---|
| `container_barcode` (only with `publish_locations`) | `label="mixed_materials [barcode]"` of the container, the form ArchivesSpace reads a barcode from |
| `latitude`, `longitude` | `normal="geo:lat,lon"` on `geogname` (a geo URI); the place stays the text |
| `rules_conventions`, `description_dates` | the root: `profiledesc/descrules` and `creation`; lower levels: `processinfo type="rules"` and `type="description_dates"` |
| `creator` and other agents | `origination label="creator"` at every level (the EAD3 file writes the root's creators only); other roles as `role="..."` on the name in `controlaccess` |
| public files | `dao`, at the record they belong to, with the title of the record when the file has none (the EAD3 file does not write files) |

`location` and `container_barcode` stay out unless `site.yml` sets `publish_locations`, as in every other file.

Read back with the EAD importer, a file written here returns every field except: a line break inside a paragraph, a 2-letter language code (written as `jpn`, `eng`, ... and read back as the 3-letter code), the place with its coordinates (the importer reads coordinates from EAD3 only, so the place comes back as a subject), and barcodes (the importer has no column for them).

## EAC-CPF

`/eac/<agent id>.xml` is an authority record in EAC-CPF (2010 revised schema) for each person, family or corporate body: the name (and the reading used for sorting, as a second form), the dates, the free-text description as `biogHist`, the authority address as `entityId`, and one `resourceRelation` for each linked record (`creatorOf`, `subjectOf`, or `other` with the role named). Only what the agent table holds is written. Where the schema demands a value the data has not got, its neutral value is used: `maintenanceStatus` is `derived`, the agency is the agency of the site, and the history has one event of the machine that wrote it. The agent page links to the file.

An agent list can be long (a test site has 4,237 agents). For a Cloudflare build the number of files matters (20,000 per deployment), so the build decides: leaf record pages come first, and when the estimate for the whole build plus one file per agent fits the budget, every agent gets a file. Otherwise the agents are written together in a few files of at most 20 MB, `/eac/agents.xml`, `/eac/agents-2.xml`, ... Each record in them is a complete EAC-CPF record, inside a wrapper element `eacCpfCollection` that is not part of the standard (EAC-CPF has no element for several records). In that case agent pages have no link. **Do not load the combined file into ArchivesSpace** (seen with 4.2.1): it reports no error, but gives every agent the names, dates and ids of all the others. Load one file per agent, or the MARC authority file below. `EAC=files|combined|off` overrides the choice. A plain web server (`HOSTING=static`) has no limit and always gets one file per agent.

## MARC authority records

`/marc-auth/agents.xml` holds one MARC 21 authority record for each person, family or organization, in one MARCXML `<collection>` (`agents-2.xml`, ... above 20 MB). Name: 100 (first indicator 3 for a family; 1 for a name with a comma or written in Chinese, Japanese or Korean characters, where the family name comes first; otherwise 0) or 110. Dates: `$d` of 100, and 046 when they are plain years or dates; the dates of an organization that are not plain go to 678. Reading used for sorting: 400 or 410. Authority address: 024. Description: 678. Agency: 040. Links to records are not written; EAC-CPF has them. ArchivesSpace 4.2.1 loads the file, but gives all agents the record id (001) of the last one. It does not join an agent from this file or from EAC-CPF with the same agent from the EAD file: merge them by hand.

## MARCXML

`/marc/<id>.xml` is one MARC 21 record for each collection, for library catalogues. The choice of fields follows the MARC export of ArchivesSpace.

| Column | MARC field |
|---|---|
| `identifier` | 099 |
| `title`, `date` | 245 `$a`, `$f` |
| `date_begin`, `date_end`, `language` | 008; 041 for the language |
| `extent` | 300, one for each extent |
| `dimensions` | 300 `$c` |
| `physical_facet` | 340 |
| `level`, `arrangement` | 351 |
| `creator` | 100 or 110 for the first, 700 or 710 for the others |
| `creator_note` | 720 |
| `notes`, `physical_characteristics`, `material_specifics`, `legal_status`, `file_plan`, `archivist_note`, `rules_conventions`, `description_dates` | 500 |
| `container` | 500, as `Container: Box 3` |
| `access_conditions`, `reproduction_conditions` | 506, 540 |
| `abstract`, `scope_content` | 520 (`abstract` first, with the first indicator 3) |
| `preferred_citation` | 524 |
| `originals_location`, `copies_location` | 535 |
| `acquisition_source`, `custodial_history` | 541, 561 |
| `separated_material`, `related_materials`, `admin_history` | 544, 544, 545 |
| `location` (only with `publish_locations`) | 852 `$c` |
| `language_note`, `finding_aids`, `publication_note` | 546, 555, 581 |
| `appraisal`, `accruals` | 583, 584 |
| agent role `subject`, `subjects`, `place` | 600 or 610, 650, 651 |
| agent role `source` and your own roles | 700 or 710, with the role in `$e` |

- Only the top-level record is written. The lower levels, and the people and subjects linked only to them, are not in the file. Use EAD3 for those.
- Text is written as it is. No punctuation is added to names or titles. A personal name with a comma is marked as surname first.
- The country of publication (008) is "unknown", and coordinates are not written.

## MODS and METS

For the files (digital objects) of a collection, the site writes two more files: `/mods/<id>.xml` and `/mets/<id>.xml`. They exist only for collections that have at least one public file. ArchivesSpace also exports MODS and METS for digital objects, and the choice of fields follows its exporters. Both files validate against the schemas of the Library of Congress (MODS 3.8, METS 1.12.1).

**MODS.** A `modsCollection` with one `mods` record for each record that has files. The record's own page and files are in `location`.

| Column | MODS element |
|---|---|
| `title` | `titleInfo/title` |
| `creator` and other agents | `name` (`namePart`, `role` with the MARC relator code); role `subject` goes to `subject/name` |
| `creator_note` | a `name` with role creator |
| `date`, `date_begin`, `date_end` | `originInfo/dateCreated`, normalised dates with `encoding="w3cdtf"` |
| `extent`, `physical_characteristics`, the file types | `physicalDescription` |
| `language` | `language/languageTerm` (ISO 639-2) |
| `scope_content` | `abstract` |
| `access_conditions`, `reproduction_conditions` | `accessCondition` (`restriction on access`, `use and reproduction`) |
| `notes`, `admin_history`, `custodial_history`, `acquisition_source`, `arrangement`, `appraisal`, `accruals`, `finding_aids`, `originals_location`, `copies_location`, `related_materials`, `publication_note`, `language_note` | `note` |
| `subjects`, `place` | `subject/topic`, `subject/geographic` (with the coordinates in `cartographics`) |
| `identifier` | `identifier` |
| the record above | `relatedItem type="host"` |
| `archivist_note`, `rules_conventions`, `description_dates` | `recordInfo` |

**METS.** One file for the collection: a `dmdSec` with Dublin Core for each record that has files, a `fileSec` with every file (`xlink:href` is an absolute address, with `MIMETYPE` and `SIZE` when known), and a logical `structMap` of the hierarchy down to the records with files.

- Differences from ArchivesSpace: dates are inside `originInfo` (ArchivesSpace writes them directly under `mods`); the access conditions use the type names of the MODS registry; the parent is `relatedItem type="host"` (ArchivesSpace nests the children as `constituent`); METS holds Dublin Core, not MODS, because it is smaller (about two thirds of the MODS on a large sample) and the MODS of the same records is in the other file; levels above the records with files are labelled in `structMap` and have no `dmdSec`; there is no empty `amdSec` and no physical `structMap`.
- One file for a whole collection, not one for each record: Cloudflare takes 20,000 files for a site. A collection that would make a file over 20 MB is cut in parts: `/mods/<id>.xml`, `/mods/<id>-2.xml` and so on (the same for METS). Each part is a complete file; each record is in one part.
- Only public records and files are written, as everywhere on the site.

## RiC-O

`/rico/<id>.ttl` holds the whole collection in RiC-O 1.1 (Turtle). The mapping follows `rico-converter` 3.0.0 directly from the database tables.

When the estimated file count fits the limit of `HOSTING` (always with `HOSTING=static`), the site also writes one Turtle file per published record at `/rico/recordResource/<id>.ttl` and one per agent at `/rico/agent/<id>.ttl`. Each record file holds the record's own triples and its instantiations, plus `rdfs:label` for every linked record, agent, subject, language or place, with the same `@base` and IRIs as the collection file. The per-collection files stay in both modes. `RICO=records|collections|auto` overrides the choice (decided after leaf pages and EAC-CPF).

## ArchivesSpace

To send the descriptions to ArchivesSpace, make the "Load via Spreadsheet" (bulk import) file. It follows the template of ArchivesSpace 4.2.1.

```
node scripts/build-from-csv.mjs site --aspace-bulk aspace.csv
```

Options:

- `--aspace-root N`: which collection, when the site has several. `N` is the record number in the built data. The file holds one collection.
- `--aspace-ead ID` or `--aspace-uri URI`: the resource in ArchivesSpace that receives the records. Without them, the EAD ID is the identifier of the top-level record.

Things to know:

- The spreadsheet adds records **under a resource that already exists** in ArchivesSpace. The collection's own record is not a row. Create the resource first. Its own description (for example the notes of the fonds) is not transferred.
- A second heading row in plain words is added, as in the ArchivesSpace template.
- The note types `abstract`, `dimensions`, `physical_facet`, `material_specifics`, `legal_status`, `preferred_citation`, `separated_material` and `file_plan` are written to the matching note columns. `location` (only with `publish_locations`) goes to the Physical Location note.
- ArchivesSpace has one note column of each type per row. So `creator_note` and `notes` share one note, and `archivist_note`, `rules_conventions` and `description_dates` share one note. A role you defined yourself (for example `photographer`) is written as a creator. The build prints how many rows were affected.
- Coordinates are not carried. The place is written as a geographic subject.
- An extent such as `3 箱` becomes the number 3 with the type 箱. The import does not add new types: if 箱 is not in the ArchivesSpace list of extent types, the record is created **without that extent**, and only the job log says so. The build names the types that are not in the list of a new ArchivesSpace 4.2.1, with the number of extents. Add them to your list first (the controlled value list "Extent Extent Type"), unless it already has them. A type also matches by the label ArchivesSpace shows for it. Other extent text goes into a physical-description note.
- Several dates and several extents (separated by `;`) each get their own columns: `begin`, `begin_2`, `number`, `number_2` and so on. The template has two of each; a third one gets extra columns, which ArchivesSpace also reads. With several extents, the portion of each is `part`.
- With several date ranges, `date` is shared out among them when it has as many parts separated by `;`. Otherwise its text becomes a date of its own, before the ranges, and the build says how many rows this affects.
- Digital objects, containers (top containers and instances) and accessions are not written. `container` is not carried to the spreadsheet.
- Rows with more people or subjects than the template has columns for get extra columns. Subjects beyond 10 in one row are left out, and the build says how many.
- A small file (3 records) was loaded into a running ArchivesSpace 4.2.1 on 2026-12-11. The tree, the dates, the notes and the people and subjects arrived; extents of a type not in its list did not. Try a small collection first, with "validate only", and read the job log: a job with such errors still ends as completed.
- Reading a spreadsheet from ArchivesSpace back into CSV is not available. To bring data from ArchivesSpace, see [Importing from ArchivesSpace](../../aspace-import/).

## AtoM

The column names of AtoM's own CSV for archival descriptions are accepted in `records.csv` as aliases. Upper and lower case do not matter. The AtoM names in the table above work as they are, so a CSV exported from AtoM can be used with little change.

- A `|` between several values becomes `;`. In `generalNote`, `publicationNote` and `archivistNote` it becomes a new paragraph.
- Only the first date event is read. A date such as `2016-00-00` becomes `2016`. Every `eventActors` name is read as a creator.
- `NULL` is read as empty. `publicationStatus` of Draft means not published.
- Some AtoM columns are accepted but ignored, with one warning: for example `qubitParentSlug`, `accessionNumber`, `repository`, `script`, `genreAccessPoints`, `physicalObjectType`, `eventTypes`, `culture`. `physicalObjectName` and `physicalObjectLocation` are read as `container` and `location` (see the table above); several values separated by `|` become `;` in `container`.
- AtoM's other templates (RAD, DACS) and its authority-record and accession CSVs are not covered.

## Language codes

`language` takes ISO 639 codes of 2 or 3 letters. EAD3, ArchivesSpace and RiC-O get the 3-letter (639-2/B) form. The conversion is built in for 35 common languages. A 2-letter code outside them is passed on as it is, and ArchivesSpace would reject it.

## Not covered on purpose

The structure of ArchivesSpace's container management (top containers, container profiles, location records, instances), accessions, collection-management events and user accounts are not part of the description. They change every day inside the system of the holding institution. The reference code (3.1.1) and the source (3.2.4) are the link back to that system. What the description carries is the plain text of where the unit is boxed (`container`, with barcode and location as internal columns).
