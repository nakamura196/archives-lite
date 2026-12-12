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

## EAD3

The site writes EAD3 for each collection, and the files validate against the EAD3 schema. A language code is written in the three-letter form that EAD3 expects (see below).

## MARCXML

`/marc/<id>.xml` is one MARC 21 record for each collection, for library catalogues. The choice of fields follows the MARC export of ArchivesSpace.

| Column | MARC field |
|---|---|
| `identifier` | 099 |
| `title`, `date` | 245 `$a`, `$f` |
| `date_begin`, `date_end`, `language` | 008; 041 for the language |
| `extent` | 300, one for each extent |
| `level`, `arrangement` | 351 |
| `creator` | 100 or 110 for the first, 700 or 710 for the others |
| `creator_note` | 720 |
| `notes`, `physical_characteristics`, `archivist_note`, `rules_conventions`, `description_dates` | 500 |
| `access_conditions`, `reproduction_conditions` | 506, 540 |
| `scope_content` | 520 |
| `originals_location`, `copies_location` | 535 |
| `acquisition_source`, `custodial_history` | 541, 561 |
| `related_materials`, `admin_history` | 544, 545 |
| `language_note`, `finding_aids`, `publication_note` | 546, 555, 581 |
| `appraisal`, `accruals` | 583, 584 |
| agent role `subject`, `subjects`, `place` | 600 or 610, 650, 651 |
| agent role `source` and your own roles | 700 or 710, with the role in `$e` |

- Only the top-level record is written. The lower levels, and the people and subjects linked only to them, are not in the file. Use EAD3 for those.
- Text is written as it is. No punctuation is added to names or titles. A personal name with a comma is marked as surname first.
- The country of publication (008) is "unknown", and coordinates are not written.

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
- ArchivesSpace has one note column of each type per row. So `creator_note` and `notes` share one note, and `archivist_note`, `rules_conventions` and `description_dates` share one note. A role you defined yourself (for example `photographer`) is written as a creator. The build prints how many rows were affected.
- Coordinates are not carried. The place is written as a geographic subject.
- An extent such as `3 箱` becomes the number 3 with the type 箱. ArchivesSpace accepts a new type only if its list can be edited. Other extent text goes into a physical-description note.
- Digital objects, containers (boxes and shelves) and accessions are not written.
- Rows with more people or subjects than the template has columns for get extra columns. Subjects beyond 10 in one row are left out, and the build says how many.
- The file has not yet been tried against a running ArchivesSpace. Try a small collection first.
- Reading a spreadsheet from ArchivesSpace back into CSV is not available. To bring data from ArchivesSpace, see [Importing from ArchivesSpace](../../aspace-import/).

## AtoM

The column names of AtoM's own CSV for archival descriptions are accepted in `records.csv` as aliases. Upper and lower case do not matter. The AtoM names in the table above work as they are, so a CSV exported from AtoM can be used with little change.

- A `|` between several values becomes `;`. In `generalNote`, `publicationNote` and `archivistNote` it becomes a new paragraph.
- Only the first date event is read. A date such as `2016-00-00` becomes `2016`. Every `eventActors` name is read as a creator.
- `NULL` is read as empty. `publicationStatus` of Draft means not published.
- Some AtoM columns are accepted but ignored, with one warning: for example `qubitParentSlug`, `accessionNumber`, `repository`, `script`, `genreAccessPoints`, `physicalObjectName`, `eventTypes`, `culture`.
- AtoM's other templates (RAD, DACS) and its authority-record and accession CSVs are not covered.

## Language codes

`language` takes ISO 639 codes of 2 or 3 letters. EAD3, ArchivesSpace and RiC-O get the 3-letter (639-2/B) form. The conversion is built in for 35 common languages. A 2-letter code outside them is passed on as it is, and ArchivesSpace would reject it.

## Not covered on purpose

Physical locations, containers, accessions, collection-management events and user accounts are not part of the description. They change every day inside the system of the holding institution. The reference code (3.1.1) and the source (3.2.4) are the link back to that system.
