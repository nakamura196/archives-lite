# EAD 2002 and EAC-CPF exports

## 2026-12-11: what was added, and why

Two exports, both generated at build time from the public export, both pure functions in `packages/core`:

- `/ead2002/<collection id>.xml` (`ead2002.ts`): the finding aid in EAD 2002, next to the EAD3 file. Reason: ArchivesSpace, AtoM
  and most older tools read EAD 2002; the importer of this project already reads it, so the two directions now match.
- `/eac/<agent id>.xml` (`eac.ts`): one EAC-CPF authority record per person, family or corporate body. Reason: the agent table
  was visible only as HTML pages and as names inside RiC-O; EAC-CPF is the archival standard for it.

Links: record page (actions line), agent page, Data page. XML links have no `download` attribute (they open in the browser).

### Validation (xmllint 2.x, schemas fetched into a temporary folder, not the repository)

- EAD 2002: `https://www.loc.gov/ead/ead.xsd` (version 20210412) with `xlink.xsd`. The fixture collections, the rich test record
  (several dates and extents, containers with barcodes, all notes, place, agents, files) with and without `publish_locations`,
  and the fixture site built with Astro (`dist/ead2002/*.xml`) all validate.
- EAC-CPF: `https://eac.staatsbibliothek-berlin.de/schema/cpf.xsd` (the 2010 revised schema, 20181201, by the SAA TS-EAS with
  the Staatsbibliothek zu Berlin). The 2.0 schema was not looked for: it is not needed for the 2010 namespace this writes.
  All fixture agents, a full record, and a record cut out of a combined file validate.
- The tests run the validation only when `EAD_SCHEMA_DIR` names a folder with `ead.xsd` and `cpf.xsd` (and xmllint exists);
  otherwise they are skipped and say so, because the schemas are not in the repository.

### EAD 2002: where the EAD3 export and this one differ (on purpose)

| Topic | EAD3 export | EAD 2002 export |
|---|---|---|
| creators of lower levels | not written (root only) | `origination label="creator"` at every level |
| roles other than creator | dropped (all access points look alike) | `role="subject"`, `"source"`, or the site's own role |
| files | not written | `dao` with `xlink:href` |
| containers | `localtype`, `containerid` | `type` as written, `id` and `parent`; barcode in `label` |
| `legalstatus` | own element | only exists inside `accessrestrict` in EAD 2002, so it shares that element |
| coordinates | `geographiccoordinates` | no element: `normal="geo:lat,lon"` on `geogname` |
| rules, dates of description | `conventiondeclaration`, `maintenanceevent` | root: `descrules`, `creation`; components: `processinfo type=` |
| dimensions, physical facet | `physdesc localtype=` (EAD3 has them only in structured form) | `physdesc/dimensions`, `physdesc/physfacet` |
| several extents | one `physdesc` each | one `physdesc` with several `extent` |

The date logic of the EAD3 export (`dateEntries`, several ranges, date text split at ";") was moved out of `did()` in `ead3.ts` into an
exported function and is shared; a test checks both exports give the same `normal` values. `para`, `LEVEL_TO_EAD` and
`CONTAINER_TYPES` were exported for the same reason. No output of the EAD3 export changed (the existing tests pass unchanged).

The importer got a one-word change: `processinfo` is typed by `@localtype` (EAD3) **or `@type`** (EAD 2002), so rules and dates of
description of a component come back into their columns.

### Round trip: export with `toEad2002`, import with `importXml`, convert back (samples/fixture, 18 records)

Everything comes back except (asserted in `ead2002-eac.test.ts`):

- `scope_content`: a line break inside a paragraph is read as a space (XML cannot tell it from wrapping). Same as EAD3.
- `language`: `ja` is written as the ISO 639-2/B code `jpn`; read back as `jpn`. Same language, other code. Same as EAD3.
- `place`, `latitude`, `longitude`: EAD 2002 has no coordinates element, and the importer reads coordinates only from EAD3
  `geographiccoordinates`; the place comes back as a subject. (Not fixed: the importer would have to learn the geo URI.)
- barcodes (`container_barcode`): the importer has no column for them (and the build drops them by default anyway).
- Better than EAD3: every creator at every level comes back, and the roles `source` and the site's own roles come back (EAD3: root
  creators only, other roles become `subject`); the container text comes back exactly (`Box 3, Folder 12; Box 4`) because the type is
  written as the text had it.
- Legal status comes back inside the access conditions (the importer reads `accessrestrict` as one note).

### EAC-CPF: values the data lacks

The schema demands: `recordId` (written `agent-<id>`), `maintenanceStatus` (`derived`), `maintenanceAgency/agencyName` (the site's
agency; the optional agency code is not written), `maintenanceHistory` with one event (`derived`, machine, `archives-lite`, the export
time), `entityType`, and one `nameEntry/part`. Not written, because the model has no such data: `languageDeclaration` (needs a script
code), places, occupations, functions, `cpfRelation` (relations between agents), `sources`, `authorizedForm`. The model has one
authority address and no scheme, so it is written as `entityId` as it is. The sorting reading (`sort_name`) is a second `nameEntry` with
`localType="sort_name"`. Dates: `1880-1950`, `1880-`, `-1950` become a `dateRange` with `standardDate`; any other text (`fl. 12th century`,
`1880-1950 (approx.)`) is kept as a `date` with the text only. Roles: `creator` is `creatorOf`, `subject` is `subjectOf`, every other role
is `other` with the role named in a `descriptiveNote`.

### How many files: the decision for agents

Agents are many (the test site has 4,237) and every file counts against the 20,000-file limit of Workers Assets (`FILE_BUDGET` 19,000).
`eacMode` in `apps/public/src/lib/data.ts`:

1. Leaf record pages are decided first, **without** the EAC files (a leaf page is worth more than an authority file; the existing rule is unchanged).
2. `estimatedFiles` is the build estimate after that decision. If `estimatedFiles + agents.length <= FILE_BUDGET`: **one file per agent**
   (`files`). `HOSTING=static` has no budget, so always `files`.
3. Else **`combined`**: `/eac/agents.xml`, `/eac/agents-2.xml`, ... of at most 20 MB each (the 25 MiB limit with a margin), the same cut as MODS/METS.
   EAC-CPF has no element for several records, so the wrapper `eacCpfCollection` is not standard (like `modsCollection` in MODS); each `eac-cpf` inside
   is complete and valid. Agent pages have no link in this mode; the Data page names the combined file.
4. `EAC=files|combined|off` forces the choice; no agents means `off`.

Rejected: (a) leaving the agents out above a threshold — loses the feature exactly where the site is largest, and combined files cost 1-2 files;
(b) one file per agent always — 4,237 files would push a 39,831-record site past the budget or turn off leaf pages that users see;
(c) a zip — not readable in the browser and not a linkable resource per agent; (d) a JSON-LD or NDJSON combined form — not EAC-CPF.

Measured (synthetic, `scale.mts` in the session scratch folder): 4,237 agents with a 90-character Japanese description and 10 linked records each
make **one 15.5 MB file in 149 ms**. A single agent linked to very many records (about 100,000) would pass 25 MiB on its own; not handled (one
authority record cannot be cut), and the record pages of such an agent are paged anyway.
The fixture site (5 agents): `files` mode, 5 files; `EAC=combined` gives one `agents.xml` with 5 records.

### Not done

- No `xml:lang`, no `languageDeclaration`: the model has no language of the description per agent.
- EAC-CPF 2.0 (a new schema) was not looked at.
- OAI-PMH is unchanged (still EAD3 and Dublin Core); EAD 2002 could be added as a second `ead` format there, which ArchivesSpace's `oai_ead` is.

## 2026-12-11: merge, list notes, and MARC authority records

- EAD 2002 also writes `bibliography` and `index` (shared `listNotes` in ead3.ts; the term is the text of `<name>`, with no `<part>`).
  Round trip and ead.xsd checked in the test.
- The importer reads the non-standard `eacCpfCollection` file this site writes for many agents.
- The formats of ArchivesSpace 4.2.1 were listed from its source (`backend/app/converters`, `backend/app/exporters`) instead of from memory.
  One was missing on both sides: MARC authority records (`marc_auth`). Added: `marc-authority.ts`, `/marc-auth/agents.xml`, and the reading of
  leader/06 = `z` records, which the importer used to skip with a warning.
- MARCXML has a standard wrapper (`collection`), so all agents go into one file at any size of site; no file-count rule as for EAC-CPF.
- Lost on the MARC round trip: the sorting reading (400/410 is not read back) and the dates of an organization that are not plain years
  (110 has no such subfield; they go to 678 and come back in the description). Validated against MARC21slim.xsd, which checks the
  structure only, not the meaning of each field. Not loaded into a library system or ArchivesSpace.
- Not covered on purpose: accession and assessment CSV (kept in a private spreadsheet), and ArchivesSpace's container label file
  (the shelf report has a CSV of containers).
