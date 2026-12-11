# Printable finding aid and repository page

## 2026-12-10

Closes gaps 25 (print / PDF of a finding aid), 15 and 23 (repository page, request) of parity-audit.md.

### Finding aid

- URL: `/collections/<id>/finding-aid/`. It sits under `collections/[id]/finding-aid/[...part].astro`; the existing
  `collections/[...path].astro` only produces sort keys and `page/<n>`, so there is no clash. The page is `noindex`.
- Content: every record of the collection in tree order, one `<section>` per record with `<h2>` (level badge and title)
  and a `<dl>` of the fields in display.ts order and labels (PUBLIC_DISPLAY_FILE applies), then agents and subjects as
  plain text (no links, so the printout has no dead ones). A table of contents lists the records that have children.
  Depth is shown by indentation only (`--fa-depth`), headings stay h1 then h2.
- Printing: the page itself has a "print / save as PDF" button (`window.print()`) and a note. `src/styles/print.css`
  hides header, footer, title band and the note; keeps each entry on one page (`break-inside: avoid`); keeps a
  heading with its fields; puts the table of contents on its own page; writes the URL after external links.
  Browser print only, no server-side PDF (nothing runs at request time).
- Cap: `PUBLIC_FINDING_AID_MAX` (default 1,500 records). Over the cap, `/finding-aid/` is an index and the parts are
  `/finding-aid/part/<n>/` (tree-order chunks of 1,500). Measured, not guessed, on a 33k-record test set (below). Why a cap:
  a page that is too large freezes the print dialog and the browser's own rendering, and a reader cannot print
  17,987 records anyway. `PUBLIC_FINDING_AID=off` removes the pages.
- Link: the "EAD3 / RiC-O" line at the foot of each record page now ends with "印刷用の目録" (`records/[id]/[...page].astro`,
  uses `findingAidOn`, `findingAidPath` from `src/lib/finding-aid.ts`).

### Measurements (EXPORT_FILE=data-33k/export.json HOSTING=static)

Build 44 s, 40,112 pages (was about 39,400 without). 718 finding-aid files: 700 collections, plus 18 parts of 3 large
collections (3013: 12 parts of 17,987 records; 27095: 4 parts of 5,671; 21565: 2 parts of 1,755), together 22 MB.
Largest file 978 KB (part of 1,500 records, about 65 KB gzip); the single page of a small collection is 5 KB.
No unsplit page is over 1,500 records, so none is over about 1 MB.
Not measured: how many printed pages that makes (about 100 pages for 1,500 entries is an estimate), and the print
preview in a real browser (see unverified).

### Repository page

`/repository/`, built only when `PUBLIC_REPOSITORY_FILE` names a YAML file (absolute, or relative to the repo root or
cwd). Keys, all optional, one value per line (`\n` in double quotes): `name, agency, address, email, phone, hours,
access, reproduction, website`. Unknown keys are an error. The mailto link has the subject "閲覧・問い合わせ（<site name>）",
nothing personal. No page when the env is unset, as for /about/. Parsing uses `parseSimpleYaml` from core, read only.
Later in site.yml (core owns it): a `repository:` block with these keys, and then `navItems` should list `/repository/`
(ja 利用案内, en Visit).

2026-12-10: edited for the public release (test-data names and local paths removed).
