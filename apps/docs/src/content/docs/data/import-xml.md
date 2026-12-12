---
title: Import from EAD, EAC-CPF and MARC
description: Turn EAD 2002, EAD3, EAC-CPF and MARCXML files into the CSV folder the site is built from, and see what the converter keeps and what it leaves out.
---

ArchivesSpace imports EAD and MARC. This site is built from CSV, so a small command converts those files into the CSV folder first. Nothing is uploaded and nothing is fetched: the command only reads the files you name.

## Use

```
npm run import:xml -- finding-aid.xml records.xml --out my-site
SITE_DIR=my-site npm run build:site
```

- One or more files; the format of each is detected from its root element (`<ead>`, EAC-CPF `<eac-cpf>` or `<eac>`, or MARCXML `<collection>` / `<record>`). Formats can be mixed.
- `--out DIR` is the folder written: `records.csv`, `agents.csv`, `subjects.csv`, `files.csv` (those that have rows), `site.yml`, and `import-report.txt`.
- `--name`, `--agency`, `--language ja|en` set the values of `site.yml`. Without them the name is the title of the first record, the agency is the repository named in the file, and the language is `ja` when most of the text is Japanese.
- An existing `records.csv` is not overwritten unless you add `--force`.

The result is checked with the same converter that builds the site. Its errors are listed, and the exit status is 1. The command ends with a report of what was changed on the way and what was left out; the same text is in `import-report.txt`.

## What becomes a record

- **EAD:** each file gives one top-level record (`archdesc`) with its components below it. `<c>` and `<c01>` to `<c12>` are both read, in `<dsc>` or nested.
- **EAC-CPF:** each `<cpfDescription>` gives one agent (a row of `agents.csv`), not a record. See "Mapping, EAC-CPF" below.
- **MARCXML:** each bibliographic record gives one top-level record. Each authority record (leader position 06 = `z`) of a person, family or organization gives one agent, like EAC-CPF. Authority records of subjects, titles and places, and deleted records, are skipped with a warning.
- **Levels.** `fonds`, `collection`, `subfonds`, `series`, `subseries`, `file` and `item` are used as they are. `recordgrp` becomes `fonds`, `subgrp` becomes `subfonds`, `class` becomes `series`. `otherlevel` is read from its text (a folder or a box becomes `file`); if the text names no level, the position decides (`series` when the component has children, else `file`). A level that is changed, or is missing, is reported.
- **Identifiers.** The `id` of a row is the identifier when it is unique in the import, else `n<number>`.

## Mapping, EAD

| EAD (2002 and EAD3) | Column |
|---|---|
| `unitid` (the first) | `identifier`; more of them go to `notes` as "Other identifier" |
| `unittitle` (the first; markup such as `emph` is removed; a `unitdate` inside it is a date) | `title` |
| `unitdate` (`normal`, several allowed), `unitdatestructured` | `date`, `date_begin`, `date_end` |
| `physdesc` / `extent`, `physdescstructured` (quantity and unit type) | `extent` (one per extent) |
| `physdesc` / `dimensions`, `physfacet`; `phystech` | `dimensions`, `physical_facet`; `physical_characteristics` |
| `origination` (`label` gives the role) | `creator`, `source`, or a role column |
| `controlaccess` / `persname`, `corpname`, `famname`, `name` (`role` or `relator` gives the role) | agents; `subject` unless a role is given |
| `controlaccess` / `subject`, `genreform`, `occupation`, `function`, `title` | `subjects` (the `source` attribute is the scheme; the parts of an EAD3 heading are joined with " -- ") |
| `controlaccess` / `geogname` with coordinates | `place`, `latitude`, `longitude` |
| other `geogname` | `subjects` |
| `langmaterial` / `language@langcode` | `language`; a descriptive note, text with no code, or text beside empty `language` elements goes to `language_note` |
| `dao`, `daogrp`/`daoloc`, `daoset` | `files.csv` (image, PDF, IIIF `info.json` or manifest); other addresses go to `notes`. In a `daoset`, a thumbnail beside an IIIF address is left out (counted) |
| `scopecontent`; `abstract` | `scope_content`; `abstract` |
| `bioghist` | `admin_history` |
| `custodhist` | `custodial_history` |
| `acqinfo`, `immediatesourceacquisition` | `acquisition_source` |
| `appraisal`, `accruals`, `arrangement` | `appraisal`, `accruals`, `arrangement` |
| `accessrestrict`, `userestrict` | `access_conditions`, `reproduction_conditions` |
| `otherfindaid`, `originalsloc`, `altformavail` | `finding_aids`, `originals_location`, `copies_location` |
| `relatedmaterial`; `separatedmaterial` | `related_materials`; `separated_material` |
| `bibliography`: each `bibref`, `archref` and list item | `bibliography` (one line each; see [Columns](../columns/)) |
| `bibliography`: paragraphs and other text | `publication_note` |
| `index` / `indexentry` (a name, subject or title, and its `ref`s or `ptrgrp`) | `index` (one line `term \| reference; reference`); a sub-entry becomes its own line `term -- sub-term` (reported) |
| `processinfo` | `archivist_note`; with `localtype="rules"` `rules_conventions`; with `localtype="description_dates"` `description_dates` |
| `odd`, `note`, `didnote` | `notes` |
| `prefercite`, `legalstatus`, `materialspec`, `fileplan` | `preferred_citation`, `legal_status`, `material_specifics`, `file_plan` |
| `container` (all of a component, "box 1, folder 2") | `container` |
| `physloc` | `location` (internal: left out of the site unless `publish_locations: yes`) |
| `conventiondeclaration`, `descrules` (header) | `rules_conventions` of the top record |
| `maintenanceevent` created or revised, `creation`, `change` (header) | `description_dates` of the top record |
| `audience="internal"` | `published` = 0 |

Paragraphs of a note are separated by a blank line. A list gives one line per item, starting with "- ". A chronology gives one line per entry ("date: event"). A table gives one line per row.

## Mapping, EAC-CPF

Both forms are read: the 2010 form (`<eac-cpf>`, namespace `urn:isbn:1-931666-33-4`) and the 2.0 form (`<eac>`, namespace `https://archivists.org/ns/eac/v2`; `<eacCpf>` is accepted too). Several `cpfDescription` in one file (2.0 `multipleIdentities`) give several agents.

| EAC-CPF | Column of `agents.csv` |
|---|---|
| `identity/nameEntry/part` of the authorized form (2010 `authorizedForm`; 2.0 `status="authorized"`; else the first entry that is not marked alternative). Parts are joined with ", " (`Smith, John`), or with a space when all are Japanese or Chinese (`山田 太郎`) | `name` |
| `entityType` (2010 text, 2.0 `value`): `person`, `corporateBody`, `family` | `kind` (`person`, `corporate`, `family`) |
| `existDates` (`date`, `dateRange` as `from-to` or `from-` when open, `dateSet`), the text as written, else `standardDate` | `dates` |
| `biogHist` (paragraphs, lists, `chronList` as one line per entry) | `description` |
| `entityId` (2010) or `identityId` (2.0) that is an http(s) address, else the `valueURI` of the name | `authority_uri` |
| `control/maintenanceAgency/agencyName` | the agency in `site.yml`, when no other file gave one |

Agents are matched by name. An EAC-CPF agent with the same name as one named in an EAD file in the same run is one agent: empty cells are filled from the EAC-CPF, a cell that has a value is kept. An agent that no record names is written to `agents.csv`, but the site shows an agent only when a record names it in a role column (`creator`, `subject`, ...), so the report says how many agents are in that case. The usual run is an EAD file and its authority records together.

Counted as left out, with the name of the element: other forms of the name (`nameEntry`), `useDates`, a second `entityId`, every other element of `description` (`occupations`, `functions`, `places`, `legalStatuses`, `mandates`, `languagesUsed`, `localDescriptions`, `generalContext`, `structureOrGenealogy`), `relations` (`cpfRelation`, `resourceRelation`, ...), and the `control` block apart from the agency name. A `cpfDescription` with no name is skipped and counted.

## Mapping, MARC authority records

| MARC | Column of `agents.csv` |
|---|---|
| 100 $a $b $c (first indicator 3: a family); 110 and 111 $a $b | `name`, `kind` |
| 100 $d, else 046 ($f $g, or $s $t) | `dates` |
| 678 | `description` |
| the first http(s) address in 024 $a, or in $0 or $1 of the name | `authority_uri` |

Other fields (4XX other forms, 5XX related names, 670 sources, ...) are counted as left out. Agents are matched by name, as for EAC-CPF.

The combined file that this site writes when it has many agents (`/eac/agents.xml`) is read too.

## Mapping, MARCXML

| MARC | Column |
|---|---|
| 099 $a, else 035 $a, else 001 | `identifier` |
| 245 $a $b $k (and $n $p) | `title` |
| 245 $f ($g as "bulk: ...") , else 260/264 $c, else 008 | `date`; the bounds when it is a year or a range of years |
| 300 $a $f | `extent` (one per field) |
| 300 $b $c, 340, 538 | `physical_characteristics` |
| 351 $c, else the leader | `level` |
| 351 $a $b | `arrangement` |
| 041 $a, else 008 | `language` |
| 100, 110, 111 | agents, role `creator` |
| 700, 710, 711 | agents; the role from $e or $4 (former owner is `source`), `subject` when there is none |
| 600, 610, 611 | agents, role `subject` |
| 630, 650, 651, 653, 655, 656, 657 | `subjects` (subdivisions joined with " -- "; the scheme from the second indicator or $2) |
| 720 | `creator_note` |
| 500 | `notes` |
| 506, 540, 542 | `access_conditions`, `reproduction_conditions` |
| 520 | `scope_content` |
| 524 | `preferred_citation` |
| 522, 585 and other 5XX | `notes`, with a label |
| 535 | `originals_location`, `copies_location` (first indicator 2) |
| 530, 534 | `copies_location`, `originals_location` |
| 541 | `acquisition_source` |
| 544 | `related_materials` |
| 545 | `admin_history` |
| 546 | `language_note` |
| 555 | `finding_aids` |
| 561 | `custodial_history` |
| 504, 510, 581 | `publication_note` |
| 583, 584 | `appraisal`, `accruals` |
| 852 $a | the agency in `site.yml` |
| 856 $u | `files.csv` when it is an image, PDF or IIIF address; the second indicator 2 (related resource) goes to `notes` |

## Nothing is left out silently

- **No column for it.** Text of an element that has no column goes to `notes` with a label ("Exhibitions: ..."), and the report counts it. The element-to-column table is one file (`packages/core/src/csv/import-map.ts`): a new column in `records.csv` needs one line there.
- **Left out.** Elements with nowhere to go (an unknown element, MARC fields such as 040 or 999, the `head` of a note) are counted per element in the report. Their text is not in the CSV.
- **Not read:** attributes other than those named above, the `eadheader` or `control` block apart from the title, the agency, the rules and the description dates, links inside the file (`ref target`; a link with a web address, `extref` or EAD3 `ref`, is written as "text (address)"), and everything in a `daoloc` or `dao` that is not an http(s) address to an image, PDF or IIIF resource (that text goes to `notes`).

## Limits

- **Dates.** A date gets bounds from `normal` (`1900/1950`, `19000101/19501231`, `1900-1950`) or, without it, only when the text is a year, a range of years, or an ISO date. Other dates keep their text in `date` and have no bounds, so they are not on the timeline or in the year filter.
- **Line breaks.** A line break inside a paragraph becomes a space, because XML cannot tell it from the wrapping of the file.
- **Roles.** A role that is not `creator`, `subject` or `source` becomes a column declared in `site.yml`; a role word that cannot be a column name is dropped to `subject`. The kind of an agent (person, corporate, family) comes from the element; a plain `name` is left to `agent_kind`.
- **Several subjects with one name.** Subjects and agents are matched by their text, so two different things with the same text are one.
- **Not read:** METS, MODS, and EAD with several `<archdesc>`.
- **EAC-CPF.** Relations between agents are not carried (agents have no relation column), and neither are occupations, places and functions. The tests use two invented files (one for each form, valid against the EAC-CPF schemas) and run over 51 small public EAC-CPF test files of the French National Archives (the converter's own test inputs; most have no name entry, so they only show that nothing breaks).
- **Round trip.** Writing a site as EAD3 (the `ead/` files) and importing it again returns every field of the description. What does not return: a line break inside a paragraph, the lower-level creators and the roles other than `creator` (the EAD3 file does not carry them), the files, and `creator_note` (it comes back as a creator agent). The test `packages/core/test/import-xml.test.ts` checks this.
- **Tested** on fictional files and on five public EAD 2002 files and three MARCXML files of the ArchivesSpace test examples; on 35 public EAD3 files of Yale University, which come from ArchivesSpace (up to 2,260 records each); and on two public EAD 2002 files whose descriptions are partly in Japanese. A finding aid written wholly in Japanese, and a MARC file with a large number of records, have not been tried.

## Security

The files are treated as untrusted. No DTD and no external entity is read, so a file cannot make the command read another file or open a network connection, and an entity that expands to a large text is refused. File size, nesting depth and the number of elements are limited.
