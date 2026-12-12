# Shelves and free space (locations.csv, container_sizes.csv, report:locations)

## 2026-12-11: first version

What: an optional `locations.csv` (code, label, capacity) and `container_sizes.csv` (type, width), a staff report
(`npm run report:locations -- <folder>`, writes HTML and two CSV files to a local folder) and counts-only build warnings.
Code: `packages/core/src/csv/locations.ts` (reading, report, warnings), `locations-report.ts` (HTML/CSV), `scripts/report-locations.mjs`.
Tests: `packages/core/test/locations.test.ts`, `scripts/test/locations-leak.test.mjs` (builds a real site and scans every output file).

Why: the "Locations and containers" row of the comparison had the columns but no way to ask "which shelves still have room?".

### What ArchivesSpace 4.2.1 does (read from the v4.2.1 tag)

- `common/schemas/location_profile.rb`: name, dimension_units, height, width, depth (all optional).
- `common/schemas/container_profile.rb`: name, url, dimension_units, extent_dimension (height, width or depth), height, width, depth, stacking_limit.
- `backend/app/model/space_calculator.rb`: for one container profile and a set of locations, it takes each location's profile, packs the
  profiles of the top containers already housed there into piles (same profile stacked up to the location height / stacking_limit, piles
  side by side across the width, towers across the depth), then counts how many more of the chosen profile fit. It reports locations with
  space, without space, and "uncalculatable" ones (no location profile, missing dimension, a container at the location without a profile).
  Units are converted to millimetres; a missing unit means inches.

### Decision: one length in millimetres

A shelf has a `capacity` = usable length (mm); a container type has a `width` (mm); free = capacity - sum of widths. Why this and not the
rest: it answers "which shelves have room?" with two small tables a cataloguer can fill in a spreadsheet, and it needs no per-container
profile record. ASpace's `extent_dimension` is the same idea reduced to one axis (shelf-run is the axis archivists measure in practice).

Rejected:
- 3-D profiles and packing (ASpace): three dimensions per shelf and per container type, a stacking limit, and a packing algorithm to
  explain. No archive that fills a CSV will maintain this, and a wrong volume is worse than an honest "unknown".
- A unit column or inches/feet: a second place to get wrong; the docs say millimetres. (ASpace converts; we do not.)
- Number of container slots per shelf: simpler still, but boxes differ in width, and it hides that the width is what runs out.
- Width on each record or container row: repeats the same number on every row of a box; a table per type is shorter. (A per-container
  override can be added later if boxes of one type differ.)

Unknown widths are not guessed: a container whose type has no width adds nothing to `used`, and the shelf status is `free_at_most`
(the free figure is an upper bound). Unknown capacity gives an empty free figure, status `unknown_capacity`.

### Container identity

Existing inventory (`apps/public/src/lib/containers.ts`) groups by the whole entry ("Box 3, Folder 12"). For shelves the unit is the part
before the first comma: a folder is not a shelf item. Identity: the barcode when given (entries pair with `;`-separated barcodes by position),
else top-level collection + name, so `Box 1` of two fonds are two boxes. Counting is per container, not per record: in the test, a box
with two records is one container.

A barcode is often typed on one record of a box only. The first version counted that box twice (one key by barcode, one by name: 100 mm too
much used in a 3-record check). Now, when a name has exactly one barcode in its collection, rows without a barcode join it; with two or more
barcodes for the name they stay apart, because it is not clear which box is meant.

A container whose rows carry two different locations is counted once, on the first, and listed as a conflict (counting it on both would
double its space). A `location` cell with several values pairs with the entries by position; any other count is reported, and that row's
containers get no location from it.

### Privacy

- The build reads the two files only for warnings and (with `publish_locations: yes`) the labels. They are not in the table list that
  feeds the Data page downloads, so they are never copied. `export.json` gets `locations: [{code,label}]` only with `publish_locations: yes`
  and only for shelves that public records name; capacity is never exported.
- Warnings are counts only: codes would end up in CI logs, which are public for a public repository. Details come from the report tool.
- The report is not built by the site build. The tool refuses `--out` inside `apps/public`, the default `./locations-report/` is in `.gitignore`,
  and the HTML has `noindex`. The tool prints a reminder.
- Test: a small site with secret-looking code, label, barcode and capacity is built for real (CSV -> export.json -> Astro, 1.6 s) and every file of the
  output (HTML, JSON, search index, EAD3, downloads) is scanned, as latin1 and utf8. Default: none found, in the build log either. With
  `publish_locations: yes`: the label appears on the inventory page, the capacity nowhere, and the two shelf files are not in the site.

### Measurements

Test fixture (packages/core/test/locations.test.ts): 9 records with a container cell give 7 containers; the box with two records (same barcode) is one container.
Not measured: large inputs (the report is a few passes over the rows and a map per container; no database).

### Limits

- Stacking, depth and height are ignored: a shelf where boxes are stacked looks fuller than it is.
- Only one `capacity` per shelf; no hierarchy of locations (building, room) beyond what you write in `label`.
- A container type is inferred from the name by stripping a trailing number ("Box 10" -> "Box"); names without a number are their own type.
- Not connected to the editor app (admin): CSV sites only.
