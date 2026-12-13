---
title: Site configuration
description: The environment variables that set the name, address, base path and options of the public site, and its SEO output.
---

## site.yml

`site/site.yml` holds the settings of a site built from a CSV. Every key is optional. An unknown key is an error, so a typo is not ignored. Only simple `key: value` lines, `#` comments and one level of indented lists or maps are read.

```yaml
name: "Example Archive"        # shown in the header and in page titles
agency: "Example Library"      # the holding institution (repository of every collection, IIIF provider)
repository_code: EXL           # short code of that institution
language: en                   # en or ja (default ja)
theme: ldas                    # ldas or aspace
agent_kind: corporate          # kind of an agent missing from agents.csv: person, corporate or family
publish_locations: no          # yes: also publish the internal columns location and container_barcode (default no)
search_variants: 髙高 嶋島       # extra variant pairs for search: the variant, then the form it is searched as
hero_image: images/top.jpg      # picture behind the top page's search area (a file beside site.yml)
hero_credit: "Photo: A. Author, CC BY 4.0"   # required with hero_image, shown on the picture
hero_credit_url: https://example.org/photo   # optional: where the credit links to
roles:                         # extra agent columns of records.csv, with display labels
  photographer: "Photographer / 撮影者"
```

`search_variants` adds pairs to the old and variant kanji table of search (see [Search](../search/)). Each pair is two characters: the variant first, then the form it is searched as. With `髙高`, searching 高橋 also finds 髙橋, and the other way round. Use it for forms the built-in table leaves out on purpose (such as 髙, 嶋, 冨) when your records use them. A pair for a character already in the table replaces the built-in pair.

`hero_image` puts a picture behind the search area of the top page. Give a `.jpg`, `.jpeg`, `.png` or `.webp` file in the same folder as `site.yml` (a sub-folder such as `images/top.jpg` is fine; a web address is not). The build copies it into the site as `hero.jpg` (or `.png`, `.webp`). The page lays a dark veil over it, so the white title and numbers stay readable on any picture. `hero_credit` is required with it and is shown in the lower right corner of the picture: write who made it and the licence, as its terms ask. `hero_credit_url` makes the credit a link, usually to the picture's source page. Use a picture you may publish (for example your own photo, or a Creative Commons one), about 1,600 px wide and under 300 KB; the build warns above 500 KB. Without `hero_image` the top page keeps its plain coloured band.

`publish_locations` decides what happens to the `location` and `container_barcode` columns of `records.csv`. With `no` (the default) they are read but left out of everything the build publishes: the data file, the downloadable copy of `records.csv`, search, the JSON and EAD3/MARCXML/RiC-O files. The `container` column is always public. See [CSV columns](../data/columns/). The shelf files `locations.csv` and `container_sizes.csv` are never published, with either setting; with `yes` the labels of the shelves in use appear on the container inventory page. See [Shelves and the shelf report](../data/locations/).

`roles` declares agent columns besides the built-in `creator`, `subject` and `source`. A value is the label, in English and Japanese separated by ` / `, or only Japanese; a plain list (`- photographer`) is also accepted. `base` and `url` also exist, but on GitHub Pages the workflow sets the address for you.

The name, the agency and the theme are used when you run `npm run build:site`; they become the environment variables below unless you set those yourself.

## Build settings (environment variables)

The public site is built with `npm run build -w apps/public`. These environment variables change the result. None is required.

| Variable | Default | Meaning |
| --- | --- | --- |
| `EXPORT_FILE` | `data/export.json` | The data file the build reads, relative to the working folder. |
| `PUBLIC_SITE_NAME` | the sample site's name | The site's name, shown in the header and in page titles. |
| `PUBLIC_AGENCY_NAME` | the sample organisation's name | The name of the holding organisation (used, for example, in structured data and the IIIF manifests). |
| `PUBLIC_SITE_URL` | the sample site's address | The address of the site, without a sub-path. Used for canonical links, the sitemap, `robots.txt`, IIIF and RiC-O identifiers and the citation block. Set it for every real site. |
| `BASE_PATH` | `/` | Sub-path for hosting such as GitHub Pages project sites. See [GitHub Pages](/deploy/github-pages/). |
| `PUBLIC_THEME` | `aspace` | Look of the site: `ldas`, or `aspace` (close to the ArchivesSpace 4 public interface). |
| `HOSTING` | `cloudflare` | `cloudflare` keeps the build under the 20,000-file limit of Workers Assets, and warns at the end about any file over its 25 MiB limit. `static` (any plain web server) has neither limit. Any other value stops the build. |
| `LEAF_PAGES` | `auto` | Whether lowest-level records get a page of their own. `on` or `off` forces it. `auto` gives every record a page when the estimated file count fits the limit of `HOSTING`; otherwise a lowest-level record is shown on its parent's page, at `#r<id>`. |
| `RICO` | `auto` | Whether each published record and agent also gets its own RiC-O Turtle file (`/rico/recordResource/<id>.ttl`, `/rico/agent/<id>.ttl`) alongside the per-collection `/rico/<id>.ttl` files. `records` or `collections` forces it. `auto` uses `records` when the estimated file count (after leaf pages and EAC-CPF) fits the limit of `HOSTING`; `HOSTING=static` always uses `records`. |
| `OUT_DIR` | `./dist` | Where the built site is written. |

## Search engines and sharing

Every page gets a unique title, a description, a canonical link, Open Graph and Twitter card tags, and favicons (`favicon.svg`, `favicon-32.png`, `apple-touch-icon.png`). A default share image (`og-default.png`, 1200 x 630) is used when a page has none of its own.

- **Sitemaps:** `/sitemap.xml` is an index of `/sitemap-<n>.xml` files, each with at most 50,000 URLs. Only the first page of each record, person, subject and the four top lists is included. The search page, the 404 page and the sorted collection lists are marked `noindex`.
- **robots.txt:** allows everything except the search page and points to the sitemap. It has no effect when the site is under a sub-path.
- **Structured data (JSON-LD):** record pages carry `Collection` (for a fonds) or `ArchiveComponent`, with name, identifier, dates, parent, holding archive and URL, plus a breadcrumb trail. Person and subject pages carry a breadcrumb trail. Unpublished records are left out.

Not checked: how the pages look in a real browser at phone and tablet widths (the layout fixes come from reading the markup), and Google's or Facebook's validators for structured data and share cards.

## Search

See [Search and browsing](/search/). Searching 國 finds 国 and the reverse.

## Planned: a YAML file

A YAML configuration file does not exist yet. The keys below are a sketch of what it may cover, not a specification. Today the environment variables above do this job.

```yaml
title: Example Archive
language: en        # en or ja
data: records.csv   # a file path or a published Google Sheets CSV URL
base: /my-repo      # needed for <owner>.github.io/<repo>/; empty for a custom domain
```
