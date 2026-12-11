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
