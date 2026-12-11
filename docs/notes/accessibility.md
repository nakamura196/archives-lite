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
