# Layout and design checks of the built public site

## 2026-12-10

### Why

Three breakages were found today by eye only, each after the page had already been built and looked at:

1. `display.yml` `colors.accent` changed only buttons and links. The title band and the pale panels stayed the
   theme's blue (fixed in `apps/public/src/lib/display.ts` `colorCss`, which now derives the palette with `color-mix`).
2. Pages ran the full window width. On a 3008px window the about page was a thin strip at the left (LDAS theme fixed
   with a 90rem cap in `src/styles/site.css`).
3. In the collection tree beside record pages (`public/tree.js`, `.tree-row`), a long `nowrap` meta
   ("ファイル・1869-04/1869-08・下位18") squeezed the title to one character per line (fixed with `flex-wrap`).
   The small sample had short meta, so it never showed; the NAJ data has long dates.

None of these is visible in the HTML source. They need a browser at several widths, with real data.

### What was built

- `scripts/check-layout.mjs` (`npm run check:layout -- --dist DIR --base /path/ --out DIR`). It serves the built
  folder itself (Node `http`, a free port, the base path), opens one page of every type in the system Chrome
  through `playwright-core` (`channel: "chrome"`, no browser download), and runs the checks below at widths
  375, 768, 1280, 1920 and 3000 (height 900). Writes a JPEG per page and width, `index.html` (contact sheet),
  `report.json`, and exits 1 on any finding. Allowlist: `scripts/layout-allowlist.json` (empty).
- Pages are found from the files, not from ids: collections are the numeric folders under `collections/`; the trees
  (`tree/<id>.json`) are walked for the deepest node with children ("series-deep") and its longest-titled leaf; agent
  and subject pages are the biggest `index.html` of their folders; the search query is the first two characters of
  the fonds title; timeline, map, data, about and repository are visited when they exist; 404 is a made-up path.
- `scripts/check-layout-samples.mjs` (`npm run check:layout:samples -- --out DIR`) builds four sites and checks each:
  `naj` (NAJ sample, aspace, base `/archives-lite/`), `naj-accent` (the same with `colors.accent "#8a2d1f"`),
  `naj-ldas` (the same accent, LDAS theme), `fixture` (`samples/fixture` through `build-from-csv.mjs`, no
  display.yml, base `/`). The theme is set explicitly, because `apps/public/data-csv/export.json` still carried
  `theme: ldas` from an older site.yml and `samples/fixture/site.yml` says `theme: ldas`.
- `scripts/test/layout-regressions.css`: re-creates the three breakages (and a violet gradient). Injected with
  `--inject-css`, every check must fail; this is how the checks were shown to catch the original bugs.
- CI (`.github/workflows/ci.yml`): runs the check on `_site` after `build:site`, uploads `_layout` when it fails.

### Checks and thresholds

| check | rule | why this threshold |
|---|---|---|
| overflow | `scrollWidth > clientWidth + 1` | 1px for sub-pixel rounding. Reports the outermost elements past the edge. |
| squeezed | a text node of > 6 characters on >= 3 lines, its box < 3 × font-size wide and <= 3 characters per line | The tree bug was 1 character per line in a ~14px box. Ordinary narrow cells (dates, counts) have <= 6 characters or fit on one or two lines. |
| strip | window > 1920px, `<main>`'s content box > 80% of the window, its text spans < 40% of the window and its centre is > 20% of the window off-centre | Up to 1920px, left-aligned short content (a list of names, the 404 text) is ordinary layout. The first rule (>= 1920px, any main) flagged 13 such pages per build. Using the content box (without padding) means a column centred by padding passes. |
| colour | fills and borders of blocks >= 600 px² and buttons, and text colours, with chroma >= 20/255 (text: >= 40) and HSL saturation >= 25%, whose hue is > 40° from the accent | The accent is read from the page (`--c-accent-fill` in aspace, `--ds-primary` in LDAS) through a probe element and a 1×1 canvas, so `color-mix()` values resolve. Tints of the accent have low chroma; slate greys (#6f7d8a, saturation 11%) count as neutral. `<mark>` and pictures are skipped. |
| gradient | `background-image` with `gradient(` on a block >= 600 px², or gradient-clipped text | User decision 2026-12-10: no decorative gradients, no second hue such as violet. |
| contrast | WCAG 2.x ratio < 4.5 (3 for >= 24px, or >= 18.66px bold), text colour × the product of ancestors' opacity, composed over the ancestors' fills; gradients: the worst stop; text over a `url()` background is skipped | 0.05 tolerance for rounding. Shows the first 8 per page. |
| overlap | links, buttons, inputs in the header whose boxes intersect by > 2×2 px (nested pairs skipped) | 2px for borders that touch. |
| image | same-origin `<img>` with `complete && naturalWidth === 0` after lazy images are made eager | Remote images are warnings only (network, third-party servers). |
| console | console errors, page errors, same-origin responses >= 400, failed same-origin requests | "Failed to load resource" is left out (the response handler reports the same thing with its URL); the 404 page's own status is expected. |

### Results

First complete run (4 builds, 17–18 pages × 5 widths each), before tuning and fixes:

- naj 13, naj-accent 13: all `strip`.
- naj-ldas 90: 85 `colour` (slate-grey input borders, a false positive) and 5 `gradient` (the LDAS `.hero`).
- fixture 60: 17 `strip`, 8 `squeezed`, 35 `contrast`.

Real problems, fixed:

1. aspace theme, every page at 3000px: `main`, title bar and header had `max-width: none`, so the content stayed at
   the left edge (the about page spanned 48–783px of 3000). New `--c-page: 120rem` and
   `--c-side: max(var(--c-gutter), calc((100% - var(--c-page)) / 2))` as the side padding of `.as-header`,
   `.as-titlebar` and `main` (`src/styles/aspace.css`): nothing changes up to a 1920px window; on 3000px the column
   is centred (540px of padding on each side; checked in the screenshot).
2. Finding aid at 375px (fixture): `.fa-fields` had `grid-template-columns: max-content 1fr`; a long label left the
   value 29–34px wide, up to 15 lines for one sentence. Now `fit-content(40%) minmax(0, 1fr)`, one column under
   40rem (`src/styles/print.css`).
3. Subject cloud counts (`.cloud-n`): the link colour at `opacity: .7` was 2.93:1 on the grey ground. Now
   `color: var(--ds-fg-muted)` (`src/styles/site.css`).
4. LDAS `.hero` had `linear-gradient(var(--ds-band), #fff)`; now a solid `var(--ds-band)` (no decorative gradients).

False positives, rule tuned (see the table): `strip` at 1920px on pages with short content; slate-grey borders
counted as a hue; duplicate "Failed to load resource" console lines.

After: 0 findings in all four builds. With `layout-regressions.css` injected: LDAS build 76 findings (colour on
`.ds-title-band`, strip on about at 3000, squeezed tree titles "14px wide over 29 lines", gradient), aspace build 82
(colour on `.as-titlebar`, strip, gradient). The aspace tree already puts the meta on its own line, so the
`nowrap` injection cannot squeeze it there.

### Not settled

- NAJ thumbnails (`https://www.digital.archives.go.jp/thumb/...`) do not load in Chrome: `net::ERR_BLOCKED_BY_ORB`
  (Opaque Response Blocking), although curl with Chrome's headers gets a valid JPEG (`image/jpeg;charset=UTF-8`,
  `access-control-allow-origin: *`). Reported as warnings, not failures. Not yet checked in a normal Chrome window;
  if it happens there too, the NAJ sample shows broken thumbnails.
- Builds running at the same time share `apps/public/.astro/.prerender` and can fail with `ERR_MODULE_NOT_FOUND`;
  the samples wrapper retries once.
- Not covered: keyboard focus order, hover/focus states, print layout, pages behind interaction (opened tree nodes
  other than the current path, the quick-search palette).

2026-12-10: edited for the public release (test-data names and local paths removed).

## 2026-12-11: false "overlap" from the closed phone menu

After the phone menu (5b5125f) the check reported 36 overlaps at 375 px, one set per page: links inside the closed
`<details>` against the search box. They are not drawn (`checkVisibility()` is false) but still have a box. The overlap
check now skips controls that `checkVisibility({ contentVisibilityAuto: true })` says are hidden.
