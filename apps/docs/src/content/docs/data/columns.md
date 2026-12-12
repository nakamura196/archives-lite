---
title: CSV columns
description: Reference for records.csv and the optional agents.csv, subjects.csv and files.csv, and for the messages the check gives.
---

`records.csv` has a header row. One row is one unit of description. **The order of rows is the order among siblings.** The columns cover every field the editor app can edit, so a round trip through the editor loses nothing.

Only `id` and `title` must exist as columns, and every row needs a `level`. The columns from `admin_history` to `longitude` are optional; so are the columns for notes without an ISAD(G) number and for containers, which follow `description_dates` in the table: an empty cell shows nothing on the page. Several values in one cell are separated by `;`.

## records.csv

| Column | Meaning |
|---|---|
| `id` | **Required.** Unique id of the row. Use the call number if you have one; otherwise any unique text. Keep it as text (see [Excel](../excel/)). |
| `parent_id` | `id` of the parent row. Empty for a top-level record. |
| `level` | **Required in every row.** `fonds`, `collection`, `subfonds`, `series`, `subseries`, `file` or `item`. |
| `identifier` | Reference code shown to readers. |
| `title` | **Required.** Title. |
| `date` | Date as displayed; free text (`1952-1965`, `昭和27年`). |
| `date_begin`, `date_end` | ISO 8601 bounds (`YYYY`, `YYYY-MM`, `YYYY-MM-DD`) for sorting. If both are empty and `date` is itself an ISO date or interval (`1950`, `1950-04/1951`), they are taken from it. Free text such as `明治〜大正` is left alone. Several date ranges: separate them with `;` in both columns, the n-th begin going with the n-th end (`1900;1950` and `1910;` mean 1900–1910 and 1950). The page shows `date` as written; sorting and the year filter use the overall span, and EAD gets one `unitdate` per range. |
| `extent` | Physical or logical extent. Several extents are separated by `;` (`3 boxes; 120 photographs`): the page shows the text as written, and EAD gets one `physdesc` per extent. |
| `creator_note` | Note on the creator (administrative or biographical history). |
| `scope_content` | Scope and content. |
| `arrangement` | System of arrangement. |
| `access_conditions` | Conditions governing access. |
| `reproduction_conditions` | Conditions governing reproduction. |
| `custodial_history` | Custodial history. |
| `notes` | Free notes. |
| `admin_history` | Administrative or biographical history of the creator (ISAD(G) 3.2.2). |
| `acquisition_source` | Immediate source of acquisition or transfer (3.2.4). |
| `appraisal` | Appraisal, destruction and scheduling (3.3.2). |
| `accruals` | Accruals (3.3.3). |
| `language` | Language of the material as ISO 639 codes (2 or 3 letters, such as `ja`, `jpn`, `en`), separated by `;`. Any other text is an error: put it in `language_note`. |
| `language_note` | Note on languages and scripts (3.4.3). |
| `physical_characteristics` | Physical characteristics and technical requirements (3.4.4). |
| `finding_aids` | Finding aids (3.4.5). |
| `originals_location` | Existence and location of originals (3.5.1). |
| `copies_location` | Existence and location of copies (3.5.2). |
| `related_materials` | Related units of description (3.5.3). |
| `publication_note` | Publication note (3.5.4). |
| `archivist_note` | Archivist's note (3.7.1). |
| `rules_conventions` | Rules or conventions used (3.7.2). |
| `description_dates` | Date(s) of the description (3.7.3). |
| `abstract` | A short summary of the unit (EAD `abstract`). |
| `dimensions` | Dimensions, as text (`30 × 20 cm`). |
| `physical_facet` | Physical facet: material, technique, colour (`Ink on paper`). |
| `material_specifics` | Details that depend on the kind of material, such as the scale of a map (EAD `materialspec`). |
| `legal_status` | Legal status of the material (EAD `legalstatus`). |
| `preferred_citation` | How the unit should be cited (EAD `prefercite`). |
| `separated_material` | Material that was separated from this unit and where it is now (EAD `separatedmaterial`). |
| `file_plan` | The plan by which the files were arranged by the creator (EAD `fileplan`). |
| `bibliography` | References, one per line (a line break inside the cell: Alt+Enter in Excel). Shown as a list; written as `bibliography` with one `bibref` per line in EAD3. See "Bibliography and index" below. |
| `index` | Index entries, one per line, as `term \| reference`. Shown as a list; written as `index` with one `indexentry` per line in EAD3. See below. |
| `container` | Where the unit is boxed, as text: `Box 3`, `Box 3, Folder 12`, `箱3`. Write a folder inside a box after a comma. Several containers are separated by `;` (`Box 3; Box 4`). **Public**: it is shown on the record page, in the search, and the site lists the records of a collection by container (see below). |
| `container_barcode` | Barcodes of the containers, separated by `;` in the same order as `container`. **Internal**: see below. |
| `location` | Where the material is kept (shelf, room). **Internal**: see below. |
| `place` | Place name, shown as a place access point. |
| `latitude`, `longitude` | Decimal degrees (latitude -90 to 90, longitude -180 to 180). Give both or neither. |
| `creator`, `subject`, `source` | Agent columns that are built in: names (or ids from `agents.csv`) separated by `;`. |
| other role columns | For example `photographer`, `donor`. Each one must be declared under `roles:` in `site.yml` (see [Site configuration](../../configuration/)); an undeclared column is an error, so a typo is not taken as a new role. |
| `subjects` | Subject terms (or ids from `subjects.csv`) separated by `;`. |
| `image`, `iiif_info`, `iiif_manifest` | Images; see [Images](../images/). |
| `published` | Empty, `1`, `true`, `yes` or `公開` is public; `0`, `false`, `no` or `非公開` is not. A record is shown only if it and every ancestor are public. Agents and subjects appear only when linked to a public record. |

### Containers, locations and the internal columns

`container` is public. `location` and `container_barcode` are internal in most archives (they say where to find the material, or identify a box), so **the build leaves them out of everything it publishes** unless you set `publish_locations: yes` in `site.yml` (see [Site configuration](../../configuration/)). The check prints a warning that says how many values were left out. The columns are left out of `export.json`, the downloadable copy of `records.csv` (the Data page), the search index, `/json/<id>.json`, EAD3, MARCXML and RiC-O. With `publish_locations: yes` they go to all of them: `location` as `physloc` in EAD3 and the barcode as the `containerid` of the container.

A collection that has at least one record with a `container` also gets a page `/collections/<id>/containers/`: its records listed by container in natural numeric order (`Box 2` comes before `Box 10`). A record in several containers is listed under each. The page is one more file in the build (counted in the file estimate that decides whether lowest-level records get their own pages).

Shelves and free space: an optional `locations.csv` and `container_sizes.csv`, and a staff-only report, are described in [Shelves and the shelf report](../locations/).

In EAD3 each container becomes a `container` element; `Box 3, Folder 12` becomes two. When the text starts with a common English word and a number (`Box 3`, `Folder 12`, `Reel 4`, `Volume 2`), its `localtype` is that word in lower case; other text, such as `箱3`, is written without a `localtype`.

### Notes that have no ISAD(G) number

`abstract`, `dimensions`, `physical_facet`, `material_specifics`, `legal_status`, `preferred_citation`, `separated_material` and `file_plan` correspond to note types of ArchivesSpace and EAD3 that ISAD(G) does not number. They are plain text.

### Bibliography and index

Two notes hold several entries in one cell, **one entry per line**. In a spreadsheet, start a new line inside the cell (Alt+Enter in Excel, Ctrl+Enter in Google Sheets); in a CSV file the cell is quoted and has line breaks. Blank lines are ignored.

- `bibliography`: one reference per line, as free text.
- `index`: one entry per line, written `term | reference`. The term is a name, a subject or a title. The reference says where to find it (`Box 3`, `p. 12`, `第3冊`). Several references are separated by `;`, as in the other cells that hold several values: `山田 太郎 | 第1箱; 第2箱`. A line without `|` is a term with no reference. The line is split at the last `|`; if a term or a reference contains `|`, write `\|`. A line that starts with `|` has no term and is an error.

```
bibliography
  『架空町史』架空町、1980 年。
  Smith, J. Letters of a town. 1999.
index
  山田 太郎 | 第1箱; 第2箱
  架空町役場 | 第3箱
  水害
```

The record page shows each as a list (the index with the references beside the term). They are in the search, in the finding aid and in the EAD3 files. They are left out of the ArchivesSpace sheet (see [Crosswalk](../crosswalk/)). Everything else about the notes, such as links from an index entry to a record, is not carried: a reference is text.

## agents.csv (optional)

Columns: `id`, `name`, `kind` (`person`, `corporate` or `family`), `dates`, `description`, `authority_uri`, `sort_name`. `sort_name` is optional: a reading (for example in kana) used to order the people index; without it the name itself is used. A cell in `records.csv` refers to an agent by its `id` here, or else by name. A name not listed is created with the kind set by `agent_kind` in `site.yml` (default `person`).

## subjects.csv (optional)

Columns: `id`, `term`, `scheme`, `authority_uri`, `sort_name`. `sort_name` is optional and works as in `agents.csv`, for the subjects index. Referred to from the `subjects` column by `id` or by term.

## files.csv (optional)

Columns: `record_id`, `image`, `iiif_info`, `iiif_manifest`, `title`, `url`. Use it when one record has more than one file, when files need titles, or when a record has both a local file and an outside link. Each row has one file for the record `record_id`.

## Messages from the check

The build lists all problems at once. Each names the file, the spreadsheet row (the header is row 1) and the column.

Errors (they stop the build): unknown or duplicated column; missing required column; empty `id`; duplicate `id`; `parent_id` that matches no row; a parent loop; unknown or empty `level`; empty `title`; a date that is not ISO; end before begin; a bad `published` value; an image path outside `images/` or an absolute path; a non-http IIIF URL; a local image file that is missing.

Warnings (the build goes on): ids, parent ids or identifiers that look like `1.23E+05` (Excel changed them); dates as Excel rewrites them (`1926/4/1`, read as `1926-04-01`); five-digit numbers in a date column (Excel date serials; also an error with a hint). Agents or subjects that may be the same, such as `Smith, John` and `Smith John`, or `議会` and `議會`: width, case, spaces, punctuation and old kanji forms are ignored. Agents with different `dates`, and subjects with different `scheme`, are taken as different. Nothing is merged; fix the CSV if they are the same. A lost leading zero (`001` became `1`) cannot be detected, so see [Excel](../excel/).

## Record URLs

Pages are numbered (`/records/<n>/`). A number given to an `id` once stays with it on later builds, as long as the build folder is kept. A new `id` that is a free positive whole number keeps its own number.

## Download of the source CSV

The site offers the public rows of each CSV as a download on its Data page (`/data/`), as UTF-8 with a BOM so that Excel opens it correctly. Unpublished rows are not included.

## Standards crosswalk

How these columns correspond to ISAD(G) and other standards is described on a separate page: [Standards crosswalk](../crosswalk/). It also lists the column names from AtoM's CSV that are accepted as aliases.
