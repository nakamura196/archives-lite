---
title: Display and About page
description: Choose which record fields to show, the header menu and the colours with display.yml, and add an About page with about.md.
---

Two optional files in `site/` change how the site looks, without any code.

## display.yml

Each part is optional; leave a part out to keep the default.

```yaml
fields:                # fields on a record page, in this order
  - identifier
  - scope_content
  - field: date_expression
    en: Date           # a label of your own, per language
    ja: 年代
  - extent
nav:                   # header menu, in this order
  - /collections/
  - /subjects/
  - path: /about/
    en: About
    ja: このサイトについて
colors:
  accent: "#8a2d1f"        # links and buttons
  accent_hover: "#b5432f"
child_list: auto       # how a record page lists its children: cards, table or auto
child_page_size: 100   # children per page of a record page (default 50)
child_columns:         # table columns, in this order
  - identifier
  - title
  - field: date_expression
    en: Date
    ja: 年代
  - extent
```

**fields.** The known names are `identifier`, `date_expression`, `extent`, `creator_note`, `custodial_history`, `scope_content`, `arrangement`, `access_conditions`, `reproduction_conditions` and `notes`. The optional columns of `records.csv` (for example `admin_history`, `abstract`, `container`) are known names too. A field you leave out is hidden everywhere on the record page. An unknown name stops the build. A bare name keeps the standard label.

**nav.** This list replaces the whole menu. The built-in paths `/collections/`, `/agents/`, `/subjects/`, `/data/`, `/about/` and `/timeline/` need no label. `/data/` and `/about/` appear in the default menu only when they exist; `/timeline/` appears only if you list it. Any other path (an outside page, for example) needs a label for each language.

**colors.** `accent` and `accent_hover` as `#rgb` or `#rrggbb`.

**child_list.** `cards` (the default) shows every field of every child, one card each. `table` shows one row per child with the columns of `child_columns`; click a row to fold open its full description, and a link to `#r<id>` opens that row. A child that has children of its own links to its own page instead. `auto` uses the table only on pages where no child has children of its own, so a long flat list (a catalogue kept as a spreadsheet, for example) becomes a table and the upper levels stay as cards. Only the title opens and closes a row, so the other cells can be selected and copied. An open row has "リンクをコピー" (a short link, `/r/#<id>`, that keeps working when the page size or the order changes; pressing it also selects the row) and "引用をコピー" (a citation line with that address); the address uses `url` in site.yml. The column headings stay in view while scrolling. A "すべて開く" button above the table opens or closes every row, and the browser remembers the choice for the next pages. On a narrow screen each row becomes a block with labels.

**child_page_size.** Children per page of a record page, from 10 to 1000. The default is 50. A smaller number makes more pages (and more files); a larger one makes long pages.

**child_columns.** The names of `fields`, plus `title`, `level` and `creator` (the linked creators). The title is always shown; if you leave it out it comes first. Without this part the columns are `identifier`, `title`, `date_expression`, `extent` and `creator`. An empty value shows as an empty cell.

Not available: dark-mode colours, settings per collection.

Use spaces, not tabs, for indentation. A mistake is reported with its line number.

## about.md

A Markdown file for the About page. The first `# heading` becomes the page title. If the file is absent, no About page is built. To add it to the menu, list `/about/` under `nav` in `display.yml` (without a `display.yml` the menu already includes it).

## The Data page

On a record page, the EAD3, EAD 2002, MARCXML, MODS and METS links open in the browser as XML; use "Save link as" to keep a file. RiC-O (Turtle) opens as plain text: browsers do not show that type, so a small script displays it. The file itself is still served as `text/turtle`, and without JavaScript the link downloads it.

`/data/` is built automatically. It shows counts and build-time reports (by collection: records, files, year range and undated records; by level of description; and how many records fill each of the six essential ISAD(G) elements), links to the CSV files of the public rows, the list of fields, and links to the EAD3, EAD 2002, EAC-CPF, MARCXML, MODS, METS, JSON, RiC-O, IIIF and sitemap files. The licence text on it is set with the environment variable `PUBLIC_DATA_LICENSE`.

`/json/<id>.json` has one collection per file, for programs that read the data. It holds `format` (`archives-lite-collection`), `version` (1), `generated`, `collection` (the collection's id), `repository`, and `records` in tree order. Each record has the fields of `records.csv` that are not empty, `parent_id`, `position`, `page` (the address of its page), and, when it has them, `agents` (with `role`), `subjects` and `files`. It is a static file, so it cannot be queried; filter it in your own program.
