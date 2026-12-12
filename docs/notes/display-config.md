# Display config (PUBLIC_DISPLAY_FILE)

## 2026-12-10

Goal: CollectionBuilder-like control (fields and their order, header menu, theme colours) from one file, without code changes.

- `PUBLIC_DISPLAY_FILE` names a YAML file read at build time by `apps/public/src/lib/display.ts`. Without it, output is unchanged.
- Verified: with default data, `diff -r` of before/after builds (themes ldas and aspace) shows no difference at all, not even in the build date (same day).
- `parseSimpleYaml` (core) cannot read lists of `key: value` items, which `fields` and `nav` need, so `display.ts` has its own minimal parser. Core is untouched.
- Colours: only `accent` and `accent_hover`. ldas maps them to `--ds-primary` / `--ds-primary-hover` (links and buttons both use them); aspace to `--c-accent-dark`+`--c-accent-fill` (links, buttons) / `--c-accent`+`--c-accent-fill-hover` (hovers). Emitted as `html:root{...}` so it beats the theme's own `:root` and `[data-theme]` rules regardless of stylesheet order.
- `fields`: the known 10 record fields only; an unknown name fails the build. In the ldas theme, identifier/date/extent still form the summary band above the list; the band follows the configured order, and a field left out of the file is hidden everywhere.
- `nav`: replaces the whole menu. Built-in paths (`/collections/ /agents/ /subjects/ /data/ /about/ /timeline/`) need no label; any other path needs `ja`/`en`. The last three are off unless listed; the pages themselves are not created by this change.
- Not done: dark-mode colours, per-collection overrides, sidebar/other lists.

## 2026-12-11 — child list as a table

Trigger: the Daisen City Archives catalogues (35 spreadsheets, about 25,000 flat rows). As cards, one screen showed 3 to 4 rows, so the site was harder to scan than the source Excel files. A table shows about 30 rows per screen.

- `child_list: cards | table | auto` and `child_columns:` in display.yml. Default `cards`: output unchanged.
- `auto` uses the table only when no child on the page has children. Upper levels keep their cards, where each child's scope note matters more than its columns.
- Leaves have no page of their own (`hasOwnPage`), so a row is a `<details>` holding the same `RecordBody` the card shows. `#r<id>` links still land on the row; a small inline script opens it on load and on `hashchange`. Without JS the row is still there, only closed.
- Rows are a `<ul>` of CSS grid lines, not a `<table>`, because a `<details>` cannot span table cells. The header is `aria-hidden`; every cell carries a visually hidden label, shown on narrow screens where the grid collapses to one column.
- Verified: NAJ demo site (`archives-lite-demo/site`, which has a display.yml without these keys), built before and after: 37,860 files, the same set. The only differences are the stylesheet (new rules, so a new hash) and build timestamps in EAC (`eventDateTime`) and MARC (`005`).
- Rejected: a component library shared by the sites. A site-specific need becomes a setting in the engine instead, so sites keep only data and config.

## 2026-12-11 — top page picture (site.yml hero_image)

Trigger: the user asked for a Daisen picture behind the top page's search area, changeable by a setting. Approved earlier the same day as "let each institution show its character" (one picture and its credit, nothing else).

- Keys in site.yml, not display.yml: `hero_image` (a file beside site.yml), `hero_credit` (required with it), `hero_credit_url`. site.yml already travels in export.json, so the setting works for both build paths (build-site.mjs and a direct `EXPORT_FILE=` build).
- build-from-csv copies the file beside export.json as `hero.<ext>`; the public site serves it from routes `[hero].jpg.ts`, `[hero].png.ts`, `[hero].webp.ts`. Only the route for the picture's own extension writes a file. A route with the extension as a parameter (`hero.[ext].ts`) was tried first: the dev server treated it as a page and answered only `/hero.jpg/` (with a trailing slash), so the CSS URL failed.
- Readability: a fixed dark veil `rgba(12,22,30,.62)` over the picture. Worst case is a white picture: the veil gives about rgb(104,111,115), and white text on it is about 5.1:1 (WCAG AA for normal text is 4.5:1). No per-picture tuning.
- Refused at build: a web address (the site would depend on another server), `..` in the path, other formats, a picture without a credit. Warning above 500 KB.
- Without `hero_image` the output is unchanged (no class, no style, no extra file).

## 2026-12-12 — footer columns, related links, news

Trigger: the user's requests for the Daisen sample: a 4-column footer like ldas-design-system, news with the latest few on the top page, and no header logo.

- Footer: name, ways to browse, the site's own pages, related links (`links:` in display.yml). The last column exists only with `links:`. This changes every site at its next build.
- The bottom line reads "Powered by archives-lite <version>" with a link to the documentation, on every site.
- The blue square before the site name (aspace theme) is removed: it stood for nothing. An institution's own logo would be a setting, when one asks.
- News: one file `news.md` (env PUBLIC_NEWS_FILE), items start with `## YYYY-MM-DD Title`. `/news/` lists them and `/news/<date>/` is one item (the user asked for a page each, to share); the top page lists 3. First built as one page with an anchor per item. Rejected: one file per item, which is more work for an archivist editing on GitHub. Items of one day are numbered from the bottom of the file, so adding one above keeps shared addresses.
- `/news/` is in the footer but not in the default header menu, which is already six entries long.
- A heading `##` without a valid date stops the build, so `##` cannot be used inside an item's text (use `###`).
- 2026-12-12: about, news and visit pages use one centred reading column (Base `narrow`, 48rem): left-aligned 46rem text left the right half of a wide window empty (user).
- 2026-12-12, checked on built sites: npm test 138 pass, 0 fail, 3 skipped; check-layout at 375–3000 px on the 25,033-record sample (aspace) and the fixture (aspace and ldas, with about, news and visit pages). Only finding: the dark veil over the hero picture reported as `gradient`, a false positive (both stops are the same colour). axe (WCAG 2.2 A/AA) on 9 pages: 0 violations; 320 px and 200 % text pass. Its "possible keyboard trap" in the footer is a false positive: Tab runs past the last link and back to the top. Not checked: a real phone, a screen reader, link previews.
- 2026-12-12: the sample `site/` now has a one-item `news.md` and a commented `links:` example, so that someone copying it finds both. The check on the 28,074-record demo also found the data page 9 px too wide at 375 px (a long address in `code`), an older bug; it now wraps.
