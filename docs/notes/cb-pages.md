# CollectionBuilder-style Data and About pages

## 2026-12-10

- `/data/` (`apps/public/src/pages/data.astro`): counts, downloads, the field list of records.csv, a licence slot.
  - Downloads: CSV files listed in `PublicExport.download` (linked as `/<value>`, i.e. the path relative to export.json becomes a site path), plus links to per-record EAD3, RiC-O, IIIF manifests and the sitemap.
  - `data.ts` does not expose `download`, so the page re-reads the export file (same `EXPORT_FILE` rule).
  - Licence text: env `PUBLIC_DATA_LICENSE` (plain text); a note is shown when unset.
  - Field descriptions live in `components/DataFieldTable.astro`, ja/en chosen by `lang` in site.ts.
- `/about/` is `pages/about/[...slug].astro`, not `about.astro`. A plain page always builds; a rest route lets `getStaticPaths` return `[]`, so no page is emitted when `PUBLIC_ABOUT_FILE` is unset or missing (a warning is logged if set but missing). With `slug: undefined` the route is `/about/`.
  - Markdown is rendered with `@astrojs/markdown-remark` (a dependency of astro, no new install); the first `# heading` becomes the page title.
  - `PUBLIC_ABOUT_FILE` is tried relative to the repo root, then relative to cwd (apps/public), or absolute.
  - Sample: `samples/naj/about.md`.
