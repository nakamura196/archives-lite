# CSV input (the CollectionBuilder-like entry point)

## 2026-12-10

Built the CSV entry point decided in TODO 4u: users give a records CSV (or .xlsx, or a Google Sheets CSV
link) plus `site.yml`; `scripts/build-from-csv.mjs` turns it into the `export.json` that `apps/public` already
reads. export.json stays an internal build file.

### Pieces

- `packages/core/src/csv/` (pure, no file or network access, usable from the editor app later)
  - `text.ts`: RFC 4180 reader/writer (no dependency); encoding detection (strict UTF-8 first, else Shift_JIS).
  - `site.ts`: a small YAML subset reader for `site.yml` and its defaults.
  - `format.ts`: the export.json type (`PublicExport`) and the CSV column lists.
  - `convert.ts`: `csvToExport()` with validation.
  - `to-csv.ts`: `exportToCsv()`, the reverse (for the editor's export and the ArchivesSpace importer).
  - `sources.ts`: Google Sheets link -> CSV URL.
- `scripts/lib/xlsx.mjs`: .xlsx reader (ZIP directory + `node:zlib` + regular expressions; no dependency).
- `scripts/build-from-csv.mjs`: reads the files, converts, copies local images, fetches sizes, writes output.
- `samples/fixture/`: fictional fixture (20 rows, levels fonds/collection/series/file/item, roles creator and
  photographer, the four image cases, files.csv, a Shift_JIS copy `records-sjis.csv`, the same data as `records.xlsx`).
- Tests: `packages/core/test/csv.test.ts`, `scripts/test/build-from-csv.test.mjs`.

### Columns

records.csv: `id, parent_id, level, identifier, title, date, date_begin, date_end, extent, creator_note,
scope_content, arrangement, access_conditions, reproduction_conditions, custodial_history, notes,` one column per
agent role, `subjects, image, iiif_info, iiif_manifest, published`. Only `id` and `title` are required as columns;
`level` is required per row. Row order = position among siblings. Several values in one cell are separated by `;`.

- The four record fields not in the TODO list (creator_note, arrangement, reproduction_conditions,
  custodial_history) are accepted, because the CSV must carry every field the editor can edit.
- Agent roles: `creator`, `subject`, `source` are built in; any other role column must be declared under `roles:`
  in site.yml (with a label: `photographer: "Photographer / 撮影者"`). An undeclared column is an error, so a typo
  is not silently taken as a new role.
- `agents.csv` (id, name, kind, dates, description, authority_uri) and `subjects.csv` (id, term, scheme,
  authority_uri) are optional. A cell refers to an agent by its `id` there, else by name. Names not listed are
  created (kind = `agent_kind` in site.yml, default person).
- `files.csv` (record_id, image, iiif_info, iiif_manifest, title, url) is optional: more than one file per record
  with titles, or a local file plus an external link (the D1 rows have both `r2_key` and `url`). Added because the
  `image` cell alone could not carry file titles, so a round trip from D1 lost them.
- `published`: empty/1/true/yes/公開 = public, 0/false/no/非公開 = not. As in `export-public.mjs`, a row is public
  only when it and every ancestor are published; agents and subjects only when linked to a public row.
- `date`: display text. When `date_begin` and `date_end` are both empty and `date` is an ISO date or interval
  (`1950`, `1950-04/1951`), the bounds are taken from it; free text such as 明治〜大正 is left alone.

### Ids

CSV ids are strings (a call number). Pages use numbers (`/records/<n>/`), so the converter keeps
`<out>/id-map.json`: a number given once stays with its CSV id. A new id that is a free positive integer keeps its
own number; others get the next free number. Deleting the output folder resets the numbers (record URLs change).
`exportToCsv` writes `id` = identifier when it is unique in the export, else the number.

### Validation

Messages name the file, the spreadsheet row (header = row 1; skipped blank rows still counted; a cell with line
breaks is one row, as in Excel) and the column. Errors stop the build; all are listed at once.
Errors: unknown or duplicated column, missing required column, empty id, duplicate id, missing parent, a parent
loop, unknown or empty level, empty title, bad date, end before begin, bad `published`, image path outside
images/ or absolute, non-http IIIF URL, local image file missing.
Warnings (Excel damage): ids, parent ids and identifiers in scientific notation (`1.23E+05`); dates as Excel
reformats them (`1926/4/1`, read as 1926-04-01); 5-digit numbers in a date column (Excel date serials, error +
hint). Lost leading zeros (001 -> 1) cannot be detected.

### Encodings and sources

- UTF-8 with or without BOM, and Shift_JIS, detected per file (strict UTF-8 decode first; Shift_JIS text is
  almost never valid UTF-8). Verified with the fixture's Shift_JIS copy: same records. Expected difference:
  〜 (U+301C) comes back as ～ (U+FF5E), because Shift_JIS has one code (0x8160) for both and the WHATWG decoder
  maps it the Windows way. Not normalised: on Windows the user's own text is U+FF5E.
- .xlsx: read without a dependency. Sheets named records/agents/subjects/files (else the first sheet is records).
  Values are taken as stored: numbers lose leading zeros and date-formatted cells are serials, so the docs must
  say "format the id and date columns as text". Not read: formulas (their cached value is used), styles, merged
  cells. Tested only with a workbook written by openpyxl 3.1.5, not with one saved by Excel itself.
- Google Sheets: "Publish to the web" links (`…/pub?…`) get `output=csv`; ordinary links (`…/edit#gid=…`) become
  `…/export?format=csv&gid=…` (needs "anyone with the link"). One URL is one sheet, so agents/subjects/files need
  `--agents` etc. An HTML answer (sheet not public) is reported as such. Not tried against a real sheet.
- UTF-16 ("Unicode text" from Excel) is not supported.

### Images (four ways)

| Cell | export.json | Manifest |
|---|---|---|
| `image` = path in images/ | `r2_key: images/<path>`, file copied to `--files-dir` (default apps/public/public/files), size read from the file | generated, as for D1 files |
| `image` = http(s) URL | `url`, size from the first 64 KB (Range request) | generated, non-IIIF image body |
| `iiif_info` = info.json URL | `url` = full image from the service, `iiif_service`, `iiif_service_type`, size from info.json | generated (body = full JPEG; no service yet, see follow-up) |
| `iiif_manifest` = manifest URL | `url`, `mime: application/ld+json`, `iiif_manifest: true` | not generated; the URL is shown as a file link |

Remote sizes and info.json results are cached in `<out>/image-sizes.json` (URL keys compatible with
add-image-sizes.mjs, plus `info:` and `mime:` keys); `--offline` uses the cache only. Image API 2 services get
`full/full/0/default.jpg`, version 3 `full/max/0/default.jpg`.

Smallest additions to the export shape (optional fields on a digital object; D1 exports never have them):
`iiif_service`, `iiif_service_type`, `iiif_manifest`. Plus top-level `site` (from site.yml, incl. `roleLabels`) and
`download`. The format version stays 2, so `data.ts` reads the file unchanged.

### Download

The converter writes the public rows of each source table to `<out>/download/<kind>.csv` (UTF-8 with BOM, CRLF,
the source's own columns). Only public rows: copying the source as it is would publish unpublished rows. The
paths go into `export.json` `download` (relative to export.json).

### Round trip

`exportToCsv(export.json) -> csvToExport` gives the same records for the fixture and for
`apps/public/data/export.json` (17 records from D1, 5 files with r2_key + url, 2 agents, 3 subjects): parent,
sibling order, all editable fields, agent links with role and agent details, subject links with scheme and URI,
files with title, r2_key, url, IIIF fields. Ignored (internal or derived): record/agent/subject/file numbers,
`root_id`, `position` values (only the order counts), `repository_id`, `created_at`, `updated_at`, file `id`,
`size`, `mime`, `width`, `height`, `published` of files (only published files are exported). Known losses:
a value containing `;` in a multi-value cell (reported by exportToCsv), more than one repository (the CSV has one
agency).

### Verified (2026-12-10)

- `npm test` 41 pass (12 new in csv.test.ts, 5 in build-from-csv.test.mjs); `npm run typecheck` passes.
- Build of the fixture: `build-from-csv.mjs samples/fixture --out <scratch>/fx-data`, then `EXPORT_FILE=<relative
  path> OUT_DIR=<scratch>/fixture-dist npm run build -w apps/public`: 47 pages, 18 record pages, manifests for the
  local (1 and 2 images), external-URL and info.json records; the existing manifest shows as a link. The copied
  fixture images were removed from apps/public/public/files afterwards.
- Remote fetches against iiif.io test resources (Image API 3 reference image "gottingen" info.json and a 400 px
  rendition; cookbook recipe 0001 manifest).

### Not done / follow-up in apps/public (other agents are editing it; not touched here)

1. `src/lib/data.ts`: `join(process.cwd(), EXPORT_FILE)` does not accept an absolute path; use `resolve`.
   (The build above had to pass a deeply relative `../../../...` path.) `data.astro` repeats the same rule.
2. Serve the downloads: copy `<dir of export.json>/download/*.csv` into the build (e.g. a build step that copies
   them to `public/download/` or `OUT_DIR/download/`). `pages/data.astro` already links `/<download value>`.
3. Local images are copied into `apps/public/public/files/images/`. `export-public.mjs` (D1 export) deletes files
   there that it does not know, so a D1 export after a CSV build removes them. Better: let the site read files
   from a folder beside EXPORT_FILE (e.g. `FILES_DIR`), then the converter can write into `<out>/files`.
4. `src/lib/iiif.ts`: when `iiif_service` is set, add `service: [{ id, type: iiif_service_type, profile: "level1" }]`
   to the image body (deep zoom) and use a small thumbnail (`/full/400,/0/default.jpg`) instead of the full image.
5. Records with `iiif_manifest`: show the external manifest in the viewer / IIIF links instead of a plain file
   link (`hasManifest`/`manifestPath` in data.ts, the record page, MediaViewer).
6. Role labels: `label(AGENT_ROLE_LABELS, role)` shows "photographer" raw; read `site.roleLabels` from
   export.json. iiif.ts maps every non-creator role to 関係者 (acceptable), ead3/rico treat it as non-creator.
7. Site settings: site.ts reads PUBLIC_SITE_NAME etc. from the environment; read `site` from export.json
   (name, agency, language, base, url, theme) so site.yml alone configures the build. Until then the converter
   prints the env line to use.
8. `.gitignore` (root): add `apps/public/data-csv/` (the converter's default output).

Also not done: a test against a workbook saved by Excel, a real Google Sheet, UTF-16 input, the docs page for
users (apps/docs), and an `npm run` alias for the converter (root package.json is shared with other work).

### apps/public follow-ups 1, 2, 3, 6, 7, 8 done (2026-12-10)

- `apps/public/export-meta.mjs` (new, plain JS so `astro.config.mjs` can import it) resolves EXPORT_FILE
  (absolute paths work now; `data.ts` and `data.astro` use it) and reads `site` from export.json.
- Site settings: `site.ts` and `astro.config.mjs` take name, agency, language, theme, url and base from
  `export.json` `site`; `PUBLIC_SITE_NAME`, `PUBLIC_AGENCY_NAME`, `PUBLIC_SITE_URL`, `PUBLIC_THEME`, `BASE_PATH`
  still override. An empty `site.url` / `site.base` in site.yml means the default.
- Role labels: `roleLabels` from `site` are merged over `AGENT_ROLE_LABELS` in `RecordBody.astro` (photographer -> 撮影者).
- Downloads and files: an Astro integration (`astro:build:done`) copies `<dir of EXPORT_FILE>/download` and
  `<dir of EXPORT_FILE>/files` (or `FILES_DIR`) into the built site. Nothing is written to `apps/public/public/`,
  so `export-public.mjs` cannot delete them. Converter should write local images to `<out>/files`
  (`--files-dir` default) instead of `apps/public/public/files`.
- `.gitignore`: `apps/public/data-csv/`.
- Checked: samples/naj/quickstart (with `--site samples/naj/site.yml`) and samples/fixture, with and without
  `BASE_PATH=/archives-lite/`: names from site.yml, `/download/records.csv`, base on the data links, local images, 撮影者.

## 2026-12-10: ISAD(G) columns, places, sort names, AtoM aliases, ArchivesSpace spreadsheet

- records.csv: 15 optional ISAD(G) columns (all 26 elements now have one), `place`, `latitude`, `longitude`.
  Table and mappings: crosswalk.md. Validation: `language` = ISO 639 codes (2 or 3 letters, `;` or `|`),
  coordinates in decimal degrees within range, both or neither. exportToCsv writes an optional column only when some
  record has a value, so a D1 export gives the same CSV as before.
- agents.csv / subjects.csv: optional `sort_name` (a reading); `/agents/` and `/subjects/` sort by it when given.
- AtoM ISAD CSV column names are accepted (crosswalk.md lists how).
- `build-from-csv.mjs`:
  - `--files-dir` now defaults to `<out>/files` (apps/public copies `<dir of EXPORT_FILE>/files` and `/download` into the
    built site; files under public/files were deleted by a later D1 export). This closes follow-up 3 above.
  - The printed build line is now `EXPORT_FILE=<abs>/export.json npm run build -w apps/public` (site settings come
    from export.json).
  - Remote image sizes are fetched 8 at a time (`--concurrency N`), one fetch per URL. Measured on
    samples/naj/quickstart (413 NAJ thumbnails): 21.3 s, then 0.1 s on a rebuild with the same `--out` (cache in
    `<out>/image-sizes.json`). Before: one at a time, over 2 minutes reported. At that rate the full NAJ sample
    (18,765 rows) needs about 16 min once; a fresh `--out` refetches everything. Warnings for images without a size
    are cut to 5 lines plus a count.
  - `--aspace-bulk FILE` (+ `--aspace-root`, `--aspace-ead`, `--aspace-uri`): ArchivesSpace bulk import CSV.
- Checked: `npm test` 47 pass, `npm run typecheck`; the fixture builds (50 pages) and its EAD3 validates against ead3.xsd.

2026-12-10: edited for the public release (test-data names and local paths removed).

## 2026-12-11: a build copies only the files its export.json names

- Problem: Astro copies `apps/public/public/files` whole, and the build copied `<dir of EXPORT_FILE>/files` and `/download`
  whole. Both folders are shared by every site built from one checkout, so the images of one site ended up in the
  build of another (5 D1 images and 3 sample images in a site that has no files). They had to be deleted by hand before a deploy.
- Now `apps/public/export-files.mjs` empties `files/` and `download/` of the built site at the end of the build, then copies
  the `r2_key`s and the `download` paths of export.json. A file beside export.json (or in `FILES_DIR`) wins over the same
  name in `public/files`. A named file that is not found is a warning, as is a name that leads outside the folder.
- Rejected: emptying `public/files` before each build. It is the local copy of the R2 files, which the D1 export reuses.
- Checked: `scripts/test/export-files.test.mjs` (one test is a real Astro build with foreign images in both folders). The three
  sites built from one checkout hold 5, 0 and 3 files, each its own.
- Limit: `npm run dev:public` still serves all of `public/files`; only the built site is filtered.
