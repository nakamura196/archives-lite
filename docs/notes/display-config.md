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
