# XML import: EAD (2002, EAD3) and MARCXML -> the CSV folder

## 2026-12-11

Why: ArchivesSpace imports EAD and MARC; archives-lite took only CSV, so a collection that exists as a finding aid
could not be started from it. `scripts/import-xml.mjs` (`npm run import:xml`) now writes the CSV folder that
`build-from-csv.mjs` reads. The pure mapping is in `packages/core/src/csv/import-*.ts`; file access, encoding and the
XML reader are in `scripts/` (`scripts/lib/xml.mjs`).

### Design

- Parsing is outside the core: `scripts/lib/xml.mjs` turns the file into a plain tree (local names, namespace URI,
  attributes by local name, children in document order with text as strings, so mixed content keeps its order).
  The core never sees a parser and stays free of dependencies.
- One table (`import-map.ts`) says which element goes to which column. A target column that `records.csv` does not
  have is not an error: the text goes to `notes` as "Label: text" and is counted as moved. The container/location
  agent can therefore add `container` and `location` to `RECORD_OPTIONAL_COLUMNS` and the lines that name them start
  to fill them. `container` and `physloc` already point at those two names; the test accepts both states.
- Nothing disappears silently: text with no column is moved to `notes` (counted), and an element with nowhere to go is
  counted per element in the report (`import-report.txt` and the screen). Attributes are not counted.
- The result is checked with `csvToExport` at the end of the command (errors give exit status 1).
- Record ids: the identifier when unique in the whole import, else `n<number>`.

### XML parser: saxes 6.0.0 (exact, no caret), devDependency

Chosen: `saxes` 6.0.0 (MIT; one dependency, `xmlchars`, ISC; no install scripts; released 2021-11-07, the last release;
used by jsdom). Why: it is a strict, namespace-aware streaming parser, so mixed-content order is the event order; it does
not read a DTD, and an entity declared in a DTD is an error ("undefined entity"), which is the entity-expansion defence
without any option to get wrong. `npm audit --audit-level=high`: 0 vulnerabilities. GitHub advisories for saxes: none.
Rejected:
- `fast-xml-parser` 5.12.1: actively maintained, but 10 advisories in 2026 alone (`gh api /advisories`), several about
  entity expansion limits being bypassed (GHSA-8r6m-32jq-jx6q high 2026-07-21, GHSA-8gc5-j5rx-235r high, GHSA-jmr7-xgp7-cmfj
  high, GHSA-m7jm-9gc2-mpf2 critical) and a ReDoS dated 2026-12-01. Its model is also a JS object, with an
  `preserveOrder` mode that is awkward for mixed content.
- `@xmldom/xmldom`: a DOM parser with 12+ advisories dated 2026-09-08 (quadratic time and memory, well-formedness bypass).
- Writing our own parser (as `scripts/lib/xlsx.mjs` does for xlsx): rejected; well-formedness, namespaces and character
  references are what a hand-made reader gets wrong, and the input is untrusted.
Cost of saxes: the last release is five years old (a mature, small package, but nobody is likely to answer an issue). If it
is dropped, `scripts/lib/xml.mjs` is the only file to change.

Security measured: a DOCTYPE with nested entities (billion-laughs shape) is refused ("undefined entity"); a DTD
`SYSTEM "file:///etc/passwd"` is ignored and never read; nesting is limited to 256, elements to 5,000,000, file size to
256 MB. A 9.2 MB EAD with 30,301 components imported in 0.7 s (write + check included).

### Measured

- Fixtures (fictional, `packages/core/test/fixtures/xml/`): EAD 2002 with a DTD declaration, EAD3, MARCXML with three
  records (one deleted). All three give 0 errors and 0 warnings from `csvToExport`, and build into a site.
- Real public files (ArchivesSpace `backend/spec/examples`, not added to the repository): EAD 2002 `afcu.xml`, `at-tracer.xml`,
  `ferris.xml`, `vmi.xml`, `wegmann.xml` (2 to 19 components each), MARCXML `at-tracer-marc-1.xml`,
  `american-communist-all-call.xml`, `IAS.xml`. All import with 0 converter errors. Four EAD files and the fixtures together
  built with `SITE_DIR=... IMAGE_SIZES=cache-only npm run build:site` (20 records, 119 pages).
  What the real files showed: `descgrp` holding a bare `<list>` (fixed: text by itself goes to `notes`); `IAS.xml` is a MARC
  authority record (leader/06 = z), not a bibliographic one (fixed: skipped with a warning; an empty import is an error);
  `otherlevel` components (mapped by position); EAD 2002 headers whose `creation` text is a date sentence ("This finding aid
  was produced using the Archivists' Toolkit 2012-02-09") go to `description_dates` as written.
- Round trip, `samples/fixture` (2 roots, 18 records) -> `toEad3` -> import -> `csvToExport`, compared record by record in
  tree order over every record column: identical except `scope_content` (one cell with a line break inside a paragraph:
  the line break is a space) and `language` (`ja;en` comes back as `jpn;eng`: the same languages, ISO 639-2/B as written by
  `toEad3`). Links: subjects all return. Agents: the EAD3 file written by `toEad3` has the creators of the root only, and
  writes every other agent as an access point without a role, so 14 creator/photographer links do not come back as such
  (6 come back as `subject`); this is a property of the exporter, not of the importer. Files: `toEad3` does not write them
  (6 in the fixture, 0 back). `creator_note` of a component is written as an `origination`, so it would come back as a creator
  agent, not as `creator_note` (the fixture has none; known, not tested).
- Round trip, `toMarcXml` of the fixture root -> import: all compared columns equal except `scope_content` (the line break).
  `toMarcXml` writes no rules and no description dates, so those are empty; it writes `place` as a 651, which the importer reads as a subject, so the place comes back as a subject, not as `place`.

### Decisions that could have gone another way

- A level archives-lite does not have: `recordgrp` -> `fonds`, `subgrp` -> `subfonds`, `class` -> `series`;
  `otherlevel` by a word in its text, else by position. Alternative: map all to `series`. Chosen to keep the hierarchy a
  reader of the finding aid expects; the warning lists each mapping.
- `geogname` with WGS 84 coordinates becomes `place` + latitude + longitude (first one only); other `geogname` become subjects.
  A `place` without coordinates is not written by `toEad3` as coordinates, so it would come back as a subject (the fixture's only place has coordinates and returns as `place`).
- MARC 7XX without a relator becomes role `subject` (an access point), not `creator`. MARC 856 with second indicator 2
  (related resource) is a note; only a link to an image, a PDF or a IIIF resource becomes a file, because a landing page in
  the `image` column would be drawn as a broken picture.
- A date gets bounds from `normal`; without it only from a plain year, year range or ISO date (reported). Alternative: parse
  free text ("circa 1900", "May 1901"): rejected, a wrong bound is worse than none (the year filter would hide or show it).
- `description_dates` and `rules_conventions` of the top record are read from the EAD header (`conventiondeclaration`,
  `descrules`, `maintenanceevent` created/revised, `creation`, `change`): taken as written.

### Not checked

- No EAD3 file written by a real system (only the one `toEad3` writes and a hand-made fixture). EAD3 `relations`, `daoset`
  with several `dao`, `physdescset` and `unitdatestructured` `dateset` are covered only by the fixture.
- MARC files with many records (only 1 to 3 records each); MARC-8 or MARC21 binary (not read: MARCXML only); 880 linked fields.
- Excel or build behaviour with a very large `notes` cell; the `container` / `location` columns (they do not exist in this
  branch; the fall-back to `notes` is tested, the use of the column is by the same table lines but not run).
- Japanese finding aids (the fixtures are English); the language guess (`ja` when more than 30% of the first 200 records'
  title and scope text is Japanese) was tried only on an English file.
- Windows and CRLF input; encodings other than UTF-8, ISO-8859-1 and UTF-16 (the decoder takes the declared label, so
  others should work, but only these three were tried).

## 2026-12-11: after merging with the container and note columns

The columns named above now exist, so `container`, `physloc`, `prefercite`, `legalstatus`, `materialspec`, `fileplan`,
`abstract`, `separatedmaterial`, `dimensions` and `physfacet` go to columns of their own, not to `notes`. Checked: an EAD3
file of a site with containers, imported again, gives 15 records with 0 errors.

## 2026-12-11: real EAD3 files and finding aids with Japanese text

The two open points of "Not checked" (no EAD3 written by a real system, no Japanese text) were tried with public files.
None of the files is added to the repository.

Files:
- EAD3: 31 files of https://github.com/YaleArchivesSpace/Archives-at-Yale-EAD3 (CC0; for each of the 11 repositories the files
  at 10, 50 and 90 % of the size order, fewer in the smallest) and 4 of https://github.com/kiddmary/ead3-export-test. They come
  from ArchivesSpace, then Yale's own transformation, so they are not the plain ArchivesSpace export. 1 to 2,260 records each.
- EAD 2002 with Japanese text: Columbia University, Sino-Japanese and Russo-Japanese War Prints (`as_ead_cul-10142303.xml` in
  https://github.com/cul/ldpd-findingaids-asi, written by ArchivesSpace; 110 records, about 4,250 Japanese characters: titles,
  artists, publishers, 明治27) and the Hoover Institution Japanese diaspora collection (`hoover/2017C46.xml` in
  https://github.com/sul-dlss/stanford-arclight-test-data; 61 records, about 380 Japanese characters).

Result: 37 of 37 files import with 0 converter errors, before and after the changes below. Measured on the 35 of them compared
with the source (every text node under `archdesc` except `head` and `script`, looked up in the CSV files): as many records as components in
every file, and no text missing except the language name (its code is kept), the repository name in `archdesc` (the agency
name of the header is used) and trailing punctuation of one title. Three were built into sites (152, 82 and 1,253 pages).

Having no errors did not mean that all was right. Found by reading the CSV, and fixed:
- EAD3 links are `ref`/`ptr` with `href`, not `extref`: their addresses were lost without being counted. They are now kept.
  So is an address without a scheme (`nissinsensonishikie.jimdo.com` in the Columbia file).
- `daoset`: ArchivesSpace writes one `dao` per file version. A manifest at `.../manifests/<id>` was not recognised and went to
  `notes`, while the 150-pixel thumbnail became the image. The manifest is now used and the thumbnail beside it left out
  (counted). A `dao` with `linkrole="image-thumbnail"` is an image also when its address has no file extension.
  `linktitle` and the `descriptivenote` of the set are used as the title (the latter was lost, not counted).
- Subdivided EAD3 subjects (several `part`) were joined with ", " ("Authors, English, 20th Century"); now " -- ". Names keep ", ".
- `conventiondeclaration`: "dacs Describing Archives: ..." is now the citation alone (the abbreviation when there is no citation).
- EAD3 `unitdate unitdatetype="bulk"` was read as an inclusive date (found by reading the code, not in these files).

Seen and left as they are:
- A `daterange` with only a `fromdate` (Yale's oral histories: a single day) gives `date_begin` without `date_end`.
- "circa 1906", "1926 August 2", "Showa 13? (1938)", "Meiji-Taisho" without `normal` stay text, as in csv-input.md.
- Placeholder pictures (`audio-default.png`, `placeholder_restricted.png`) are imported as images: nothing in the file says so.
- Role codes without a built-in meaning (`ive`, `ivr`, `art`) become columns labelled with the code; edit the label in site.yml.

Still not checked: a finding aid written wholly in Japanese by an institution in Japan (no public file was found: the web searches
gave none, and record addresses of the National Archives of Japan with `.xml` answer 404), the language guess on such a file,
and the plain EAD3 export of ArchivesSpace.

## 2026-12-11: index and bibliography are read; EAC-CPF files become agents

What
- `<index>` and `<bibliography>` of EAD 2002 and EAD3 are read into the new `index` and `bibliography` columns (one entry per line,
  see crosswalk.md). `bibref`, `archref` and list items of a bibliography are lines of `bibliography`; paragraphs in the same element
  still go to `publication_note`, so a bibliography with only a paragraph imports as before. An `indexentry` (any access-point
  element, or a `namegrp`) with its `ref` / `ptrgrp` is one line `term | reference; reference`. The code is `csv/import-lists.ts`.
- `npm run import:xml` also reads EAC-CPF: the 2010 form (`eac-cpf`, `urn:isbn:1-931666-33-4`) and 2.0 (`eac`, `https://archivists.org/ns/eac/v2`).
  One `cpfDescription` is one row of `agents.csv`: name, kind, dates, `biogHist` as description, an http `entityId`/`identityId` as
  authority_uri. The code is `csv/import-eac.ts`; `Builder.agentRecord` (import-build.ts) merges by name with agents already read.

Facts found on the way
- The 2.0 root is `<eac>`, not `<eacCpf>` (the XSD from the SAA-SDT work, copy in UIUCLibrary/aspace-eac-cpf-2). It also differs in
  small ways that a reader written from the 2010 form would miss: `entityType` has `@value`, the id element is `identityId`,
  `nameEntry` has `@status`, `maintenanceStatus` is an attribute of `control`, and `multipleIdentities` needs at least two
  descriptions. The importer takes `eac`, `eacCpf` and `eac-cpf` as roots.
- A French National Archives test input marks the authorized name with `localType="autorisée"`, not with `authorizedForm`.
  The rule "marked authorized, else the first not marked alternative, else the first" gives the right name there, since the
  authorized one is first. A `localType` word in any language is not read.
- `csvToExport` drops an agent that no record names, without a message. An EAC-CPF-only import therefore builds a site with no
  agents. The importer now warns with the count; the usual use is an EAD file and its authority records in one run.
- The old test used `<index>` as its example of an element that is counted as left out. It now checks that the index is read.

Rejected
- Agent relations (`cpfRelation`) into `description`: they would be text that nothing links to. They are counted as left out.
- `occupations`, `places`, `functions` into `description` with a label: possible, but the text is a list of controlled terms, and
  mixing them with the history would make the cell hard to read. Counted as left out; add a column first if they matter.
- Joining name parts always with ", ": for a name like surname 山田 and forename 太郎 it gives "山田, 太郎". Parts that are all
  Japanese or Chinese are joined with a space. This is a guess about the usual way to write such names.
- Writing the alternative forms of a name into `sort_name`: nothing says that a form is a reading.

Checked
- Two invented files with Japanese text (`packages/core/test/fixtures/xml/eac-cpf-2010.xml`, `eac-2.xml`): the first validates against
  `cpf.xsd` of the Staatsbibliothek zu Berlin (2010 schema), the second against the EAC-CPF 2.0 XSD (`xmllint --schema`, schemas kept outside the repository).
- 51 public EAC-CPF test inputs of the French National Archives (`ArchivesNationalesFR/rico-converter`, `eac2rico/*/input.xml`),
  fetched to a scratch folder and not committed: none fails; 26 have no name entry and are counted ("cpfDescription without a name");
  3 agents result. They are fragments for testing a converter, so this shows robustness, not coverage of real authority files.
- Real authority files could not be fetched: SNAC and the AtoM demo answer with a bot check, which was not worked around.

Not checked
- A full-size authority file from SNAC, Archives Portal Europe or AtoM; EAC-CPF written by ArchivesSpace's exporter.
- `useDates`, parallel names (`nameEntryParallel`) are only counted.
