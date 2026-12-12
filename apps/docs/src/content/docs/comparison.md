---
title: Compared with ArchivesSpace
description: What a static site needs and costs compared with running ArchivesSpace, what it lacks, and where it can be hosted.
---

%%PRODUCT%% builds a static website from archival description. [ArchivesSpace](https://archivesspace.org/) is a server application. This page compares the two so you can judge which fits your archive.

In short: if you want to publish a finding aid and let people search it, a static site is enough and costs little. If you need ArchivesSpace's own functions, such as accessions, shelf management on screen or user roles, you need ArchivesSpace.

## What a static site is

A **dynamic** site builds each page when a visitor opens it. A program on the server reads the database and returns the page. ArchivesSpace works this way.

A **static** site builds every page in advance and saves it as a file. The server only hands the files over. When the description changes, you build again and upload again.

Because a static site only serves files, it can sit on a cheap rental server or on a free hosting service.

## What ArchivesSpace needs

These are the requirements in the [ArchivesSpace getting started guide](https://docs.archivesspace.org/administration/getting_started/) (checked 2026-12-10).

| Item | Requirement |
|---|---|
| Memory | At least 1,024 MB, 2 GB recommended (for ArchivesSpace itself) |
| Java | 17 or 21 (tested with v4.2.0) |
| Database | MySQL is required for production (5.x or 8.x) |
| Search | A separate Solr is required from v3.2.0. Solr 9 from v4.2.0 |

Running ArchivesSpace, MySQL and Solr on one machine needs about 4 GB of memory. This is our estimate, not an official figure.

These programs must keep running, and the operating system, Java and the database need regular updates. In practice you need a server of your own (a VPS), and someone who looks after it.

## Results on the same data

The three repositories on an ArchivesSpace 4.2.1 server were exported through its API and loaded into %%PRODUCT%% on a local machine (2026-12-09). The counts matched: 703 collections and 39,120 archival objects, 39,823 records in total.

| Item | Result |
|---|---|
| Import | 39,823 records in 4.4 seconds. Loading a 1,941-record subset into ArchivesSpace through its API took about 2 minutes (measured 2026-10-28) |
| Japanese search | Substring and order-aware matching. In a test on 2026-10-28, ArchivesSpace's default Solr missed アルバ and over-matched 真写 |
| Search speed (local, 40,000 records) | About 10 ms or less per query, including two-character queries. Not measured on a remote database |
| Public site build (33,360 records, 2026-12-10) | 41,729 files and 280 MB in 39.1 seconds with a page for every record |

Search covers filters (type, repository, collection, name, subject), sorting (relevance, title, year, identifier) and a year range. With a very large site, an empty search with a filter needs a search word first. The search index is downloaded in the browser, about 1.46 MB compressed at 40,000 records.

%%PRODUCT%% also stores and serves the files themselves. ArchivesSpace digital objects hold only URLs.

## The number of files

A static site makes one file per page. Two limits follow.

- **Plain static hosting** (GitHub Pages, a rental server, S3 with CloudFront) has no file limit in the build. Every record gets its own page. Set `HOSTING=static` when you build.
- **Cloudflare Workers** accepts up to 20,000 files per deployment on the free plan. When the estimate goes above 19,000 files, records without children no longer get a page of their own. They are listed on their parent's page and can still be linked by anchor. The default build for Cloudflare does this automatically.

So the limit of about 18,000 records applies to Cloudflare only. Upload time and each host's own settings were not measured for the 41,729-file build.

## What %%PRODUCT%% lacks

Based on a comparison with ArchivesSpace 4.2.1 (2026-12-09 to 2026-12-11; the import and export formats were read from its source code).

The last column says why each feature is missing.

- **Not built yet:** a static site can do it, but %%PRODUCT%% does not have it yet.
- **Not planned:** a static site can do it, but we decided not to build it.
- **Static site:** a static site cannot do it. It needs a server that answers each request.
- **Editing side:** the tool you edit the data in already does it. With Google Sheets or Excel and git, this covers editing together, history and bulk edits.

| Feature | ArchivesSpace | %%PRODUCT%% | Why missing |
|---|---|---|---|
| Languages of the public interface | 11, with a switcher | Japanese only (menus, search page, field labels) | Not planned |
| Advanced search | By field, with AND, OR and NOT | All words must occur. Results can be narrowed by level, repository, collection, name, subject and year | Not built yet |
| Agent pages | Several names, dates, biography, relations to other agents, functions, linked records | One name, kind, dates, a description, an authority link, linked records | Not built yet |
| Filters on the list of collections | Yes | No. Six sort orders | Not built yet |
| Reading-room requests | A form on the record page, sent by e-mail | An e-mail link on the repository page | Static site (a form needs a server to receive it) |
| Search with JavaScript turned off | Works | Does not work. Record pages and lists can still be read | Static site |
| Physical locations and containers (boxes, shelves, barcodes) | Managed as records of their own, with a space calculator (height, width, depth) | Tables: containers in `records.csv`, shelves in `locations.csv`. The site lists records by container. A staff report (`npm run report:locations`) gives used and free space per shelf, by length only. Shelf locations and barcodes are left out of the site unless you turn them on | Editing side (the tables are edited in the spreadsheet) |
| Accessions | Yes | No | Editing side (a private spreadsheet; accession records can hold donor names and valuations, so keep them out of a public repository) |
| EAD notes | About 30 types, typed in forms | Every type in the CSV, including an index and a bibliography with one entry per line. The optional editor app has forms for 7 | Editing side (the other notes are columns of the spreadsheet) |
| Merging duplicate agents or subjects | Yes, in the staff interface | The build warns about likely duplicates | Editing side (fix the names in the spreadsheet) |
| Import formats | EAD, EAC-CPF, MARCXML (bibliographic and authority), and CSV for several kinds of record, including accessions and assessments | CSV; and EAD 2002, EAD3, EAC-CPF and MARCXML (bibliographic and authority) through a converter (`npm run import:xml`) that writes the CSV. No accessions or assessments | Editing side (accessions and assessments stay in a private spreadsheet) |
| Reports | On demand, in the staff interface | On the Data page, made at build time: counts by collection and by level of description, and how many records fill each of the six essential ISAD(G) elements. Printable finding aid | Static site (on demand reports) |
| Public API with queries | Yes | Static files only (EAD3, EAD 2002, EAC-CPF, MARCXML, MODS, METS, JSON, RiC-O, IIIF, search index) | Static site |
| Editing together, protection against overwriting | Yes | No | Editing side (Google Sheets) |
| Edit history | Yes | No | Editing side (git or the spreadsheet's version history) |
| Roles and permissions per user | Yes | No | Editing side (sharing settings of the sheet, GitHub permissions) |
| Batch editing, reordering the tree | Yes | No | Editing side (edit columns and row order in the spreadsheet) |

Records with images have a viewer with zoom inside the page (see [Images](../data/images/#the-viewer)). It opens the IIIF manifests the site generates and manifests published elsewhere. ArchivesSpace 4.2.1 has no built-in viewer, but the 5.0 release candidate embeds one (checked 2026-12-10).

The export formats of ArchivesSpace are all there: EAD 2002, EAD3, EAC-CPF, MARCXML (one record per collection, and authority records), MODS and METS (collections with files), Dublin Core (through OAI-PMH) and a printable finding aid. IIIF and RiC-O (experimental) come on top. The content of each format is not identical to what ArchivesSpace writes; see the [crosswalk](../data/crosswalk/).

Repositories (with a publish switch for each), OAI-PMH, and several dates and extents per record (separated by `;` in the CSV) are supported, so they are not in this table.

:::note
RiC-O output (Turtle per record) exists but is experimental. Do not rely on it as a finished mapping. As far as we could find (2026-12-10), neither ArchivesSpace nor AtoM exports RiC-O in its core.
:::

## Where to host

| Host | ArchivesSpace | Static site |
|---|---|---|
| VPS (a virtual server you manage) | Yes | Yes |
| Rental web hosting (shared) | No | Yes |
| Amazon S3 with CloudFront | No | Yes |
| Cloudflare | No | Yes, up to 20,000 files |
| GitHub Pages | No | Yes, public only |

A shared rental server is not meant for installing and running Java, MySQL and Solr yourself. A static site can move between hosts later: you only upload the files again.

## Yearly cost

Prices were checked on 2026-12-10. Check the official pages again before you decide.

| Option | Per year | Notes |
|---|---|---|
| ArchivesSpace on a Sakura VPS, 4 GB | 38,720 yen | 4 cores, 200 GB SSD. Tax included, 12-month payment, Ishikari region. Tokyo and Osaka cost more |
| ArchivesSpace on a Sakura VPS, 2 GB | 19,118 yen | 3 cores, 100 GB SSD. Fills up with ArchivesSpace's recommended 2 GB alone |
| Static site on Sakura rental server, Light | 1,980 yen | 100 GB SSD. 12-month payment only |
| Static site on CloudFront with S3, Free plan | 0 | 1 million requests and 100 GB transfer per month, 5 GB of S3 included |
| Static site on Cloudflare, free tier | 0 | Up to 20,000 files. Access is free for up to 50 users |
| Static site on GitHub Pages | 0 | Site up to 1 GB, soft limit of 100 GB transfer per month. Public only |

A domain name costs extra in every case. A .jp name is 3,982 yen per year. When a free tier is exceeded, the service stops or you reduce usage.

Official pages:

- [Sakura rental server](https://rs.sakura.ad.jp/plan/)
- [Sakura VPS](https://vps.sakura.ad.jp/specification/)
- [Sakura domain](https://domain.sakura.ad.jp/specification/)
- [Amazon CloudFront](https://aws.amazon.com/cloudfront/pricing/)
- [Cloudflare Workers limits](https://developers.cloudflare.com/workers/platform/limits/)
- [Cloudflare R2](https://developers.cloudflare.com/r2/pricing/)
- [Cloudflare Zero Trust](https://www.cloudflare.com/plans/zero-trust-services/)
- [GitHub Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)

## Maintenance effort

| Option | Regular work |
|---|---|
| ArchivesSpace on a VPS | OS updates and restarts. Updates of Java, MySQL and Solr. ArchivesSpace version upgrades. Database backups and checking that they can be restored. Renewing the SSL certificate. Responding when it stops |
| Static site | Build and upload again after the description changes (automatic on GitHub). Update the site's components a few times a year. No server to update |
| Static site plus an editing app on Cloudflare | The above, plus updates of the app's components and exporting the data as a backup. Cloudflare updates the servers |

ArchivesSpace needs a server administrator. A static site needs only the people who edit the description.

## Restricting who can view

You may want this before publication, or for internal use.

| Host | How |
|---|---|
| Cloudflare | Cloudflare Access: only registered email addresses. Free for up to 50 users |
| CloudFront with S3 | CloudFront Functions can ask for a shared ID and password |
| GitHub Pages | Not possible. A paid GitHub enterprise plan is required |
| Rental server | Has access control. We did not check the details |
| ArchivesSpace | User accounts and permissions |

## Related tools

Static sites for archival description exist, but we found none that does what %%PRODUCT%% does. A survey was made on 2026-12-10, and repository facts were checked with the GitHub API.

- **staticAid** (Jekyll, MIT) and **CAIT** (Caltech) build static pages from ArchivesSpace data. They read the ArchivesSpace API, so they still need a running ArchivesSpace. staticAid's recent commits are only from Dependabot. CAIT is archived (last push 2018-03).
- **CollectionBuilder**, **Wax** and **Canopy IIIF** build static sites for digital collections at item level. CollectionBuilder's `parentid` gives only two levels.
- **ArcLight** (Rails and Solr), **AtoM** (MySQL and Elasticsearch) and the **ArchivesSpace public interface** handle hierarchies but need a server.
- **staticSearch** (the Endings project) adds search to static sites. It is a search layer, not a finding-aid tool.

We found none that takes a multi-level table, builds a static site with search in the browser, makes IIIF manifests and exports RiC-O. Whether staticAid offers search or IIIF was not checked.
