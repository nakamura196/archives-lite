# Accessibility check of the public site

## 2026-12-10

Method: no axe or pa11y is installed (`npx` would have to download it, not done). Instead a scripted checklist over built
HTML (a small sample, both themes, and every 40th file of the static build of a 33k-record test set, 1,003 files) and contrast ratios computed from
the CSS variables (WCAG 2.x formula). This is weaker than axe; it does not cover ARIA misuse, keyboard order or screen reader behaviour.

### Fixed

1. No skip link. Added "本文へ移動" (English "Skip to main content") as the first element of `body`, target
   `<main id="main" tabindex="-1">`, shown on focus (`src/styles/a11y.css`).
2. Title band meta (LDAS theme, `.ds-page-meta`): #bfdcee on #17709d is 3.82:1, below 4.5. Now white (5.47).
3. ArchivesSpace theme link hover #2292ca: 3.48:1 on white, 3.21 on the grey ground. Hover now #125a7e (7.4).
4. Text field borders: #bfdcee / #cfd7de on white are 1.4:1 (non-text contrast needs 3:1). Now #6f7d8a (4.2).
5. The themes set `outline: 0` on `:focus` of search fields and keep only a border colour and an 18% ring, so the
   global `:focus-visible` outline did not apply. A 3px outline is put back for those fields.

### Needs a change in a file this task did not own

- Heading order: the collections list (`/collections/…`, 6 of 41 small-sample pages, 5 of 1,003 sampled test-set pages) goes h1 then h3
  (collection cards use h3). `CollectionCard.astro` should use h2. Everything else sampled has one h1 and no skipped level.

### Checked and fine (script)

`lang` on every page; one `<title>`; every `<nav>` labelled; every image has `alt`; every form field has an
`aria-label` or id; no unnamed buttons or links; no duplicate ids; `main` landmark present on every page.

### Contrast (computed)

All body text, muted text, links, badges and button text pass 4.5:1 in both themes (lowest: muted #626e79 on #f4f6f8 at
4.82, on #f0f3f6 at 4.68; link in the LDAS theme on the light band 4.84). Failing before the fixes: items 2, 3, 4.
The accent colour override (PUBLIC_DISPLAY_FILE `colors`) is not checked: a site owner can choose a low-contrast colour.
`display.ts` could warn when the chosen accent is under 4.5:1 on white.

### Not verified

Keyboard walk-through, zoom to 200%, reduced motion (the aspace theme uses view transitions), the tree and ⌘K palette
with a screen reader, colour in dark mode (the site forces `class="light"`), print preview of the finding aid in a browser.

2026-12-10: edited for the public release (test-data names and local paths removed).

## 2026-12-11: WCAG 2.2 A/AA audit and fixes

Goal: level AA, which covers what Japanese local governments ask for (JIS X 8341-3:2016 has the same criteria as WCAG 2.0).
This is our own check with tools and by reading the code. It is **not** a conformance claim: a JIS test needs a declared
set of pages and a human tester, done by the institution for its own site.

Method: axe-core 4.14.1 plus runtime probes (skip link, focus, 320 px, 200 % text, text spacing, titles) on 20 pages of two
builds (the NAJ sample and a 25,000-record municipal catalogue with the table view); a source review of `apps/public` in
three parts; keyboard scripts in Chrome. Page list for the public demo: `docs/a11y/pages.json`.

### Found and fixed

| SC | What was wrong | Fix |
|---|---|---|
| 2.1.1 | Rows of the child table could not be opened by keyboard: the click handler let only the title text through, and Enter/Space click the row itself | `ChildTable.astro` lets keyboard clicks through |
| 2.1.4 | `/` opened the quick search, with no way to turn it off | removed; Ctrl/Cmd+K stays |
| 1.4.1 | Links in text differed from it by colour only | underlined in `a11y.css` |
| 4.1.2 | Home histogram: links inside `role="img"`; over a hundred thin tab stops | now a mouse shortcut only (`aria-hidden`), with a link to the timeline below it, which lists the same years |
| 4.1.2 | Timeline: a link inside `<summary>` | the decade is plain text; its search link is the first line inside |
| 4.1.2 | Quick search: the highlighted choice was never announced; headings were loose items in the listbox | `aria-activedescendant`, groups, a count |
| 4.1.2 | Tree button said "open" also when open | it names the branch; the state comes from `aria-expanded` |
| 2.4.3 | Focus was lost after a page, facet or chip link, "show more" (tree, facets) and a map cluster | focus moves to the result count, the first new item, or the map |
| 2.4.7 | Buttons had a pale blue focus glow (about 1.5:1) | 3px outline |
| 2.4.11 | Focused and linked elements could sit under the fixed header | `scroll-padding-top` |
| 4.1.3 | Name filter counts and "copied" on the cite button were silent | `role="status"` |
| 1.4.10 | The tree overflowed by a few pixels at 320 px | its meta text may wrap |
| 2.4.2 | Every search had the same page title | the query is in the title |
| 2.5.3 | The scope chip's name lacked its visible text | name built from the text |

Also: ←/→ no longer leave the page while Shift is held or a player has the focus; search forms and menus have Japanese names.

### Not met, or up to the content

- 1.2.1-1.2.5 (captions, transcripts, audio description): the site shows audio and video but has no field for captions or
  transcripts. A site that publishes recordings must add them at the source (for example YouTube captions).
- 1.1.1: a file without a title uses the record's title or the file name as its text alternative.
- 3.1.2: titles in another language are not marked with `lang`; the data does not say which they are.
- 2.5.8: map markers of a single place are 22 px. The list below the map reaches the same places.
- 1.4.3: `colors.accent` in display.yml is not checked; a site owner can choose a colour that is too pale.
- 1.4.4: in the table view a text-only enlargement to 200 % scrolls sideways at 1280 px. Browser zoom to 200 % does not.

### Not checked

Screen readers (VoiceOver, NVDA), Safari and Firefox, the OpenSeadragon canvas, the map, the LDAS theme at run time, print.
"Possible keyboard trap" in the probe is a false alarm where the same link address follows itself.

## 2026-12-12 — phone check, quick-search close button

Checked the 25,033-record sample in Safari on an iOS 26.2 simulator (3 pages) and in WebKit at iPhone 15 size (10 pages): no page wider than
the screen, no script errors. The accessibility tree of the top, news and about pages has names and a sensible order.
Found: on a touch screen the quick search showed a key hint "esc" that did nothing when tapped; only a tap outside closed it.
Now a 閉じる button closes it, and the keyboard hints at its foot are hidden on touch screens.
Still not checked: VoiceOver itself, a real phone.
Found, not fixed: with the quick search open, axe reports `nested-interactive` (each candidate is an option that contains a link). Earlier runs had the window closed.
