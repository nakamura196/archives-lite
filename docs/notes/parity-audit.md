# Public-side parity audit: archives-lite vs ArchivesSpace PUI and AtoM

## 2026-12-10

Question: is the static public site (apps/public) inferior to the public interfaces of ArchivesSpace (PUI)
and AtoM for a person looking up archival description? This entry lists every end-user feature found,
states gaps plainly, and marks what could not be confirmed.

### Sources and method

- archives-lite: `apps/public/src`, `apps/public/public/*.js`, the notes in this folder, and two builds of the
  A 33k-record ArchivesSpace test set (33,360 records, 4,237 agents, 63 subjects, no digital objects) served locally by
  `python -m http.server`: `dist-33k-aspace` (aspace theme, port 4331, static hosting mode, leaf pages on,
  41,825 files, 512 MB) and `dist-33k-static` (default theme, port 4330, built earlier on 2026-12-10).
  Small sample build (`apps/public/dist`) for images and IIIF.
- ArchivesSpace: tag v4.2.1 via `gh api repos/archivesspace/archivesspace/contents/...`
  (`public/config/routes.rb`, `common/config/config-defaults.rb`, `public/app/views/shared/*`,
  `solr/schema.xml`, `backend/app/lib/oai/*`), master for v5.0.0-RC1 changes, and `archivesspace/tech-docs`.
  No local instance was running (localhost:8081 and 8090 refused), so nothing on ArchivesSpace was measured today;
  earlier measurements on a live ArchivesSpace are cited from the prototype log (not published).
- AtoM: tag v2.10.2 via `gh api repos/artefactual/atom/contents/...` (`plugins/`, `apps/qubit/modules/*`,
  `data/fixtures/settings.yml`, `plugins/arElasticSearchPlugin/config/search.yml`, `lib/task/tools/`) and
  `artefactual/atom-docs` (branch 2.10). No AtoM instance was used.
- GitHub code search only covers default branches and is incomplete; "not found" from code search is weaker
  evidence than reading a file, and is marked so.
- Search download sizes were computed by a Node script that applies search.js's key-file and shard rules to the
  built index files and gzips each file (scratch script, not committed). It is a simulation, not a browser trace.

### Table

Status is for archives-lite against the better of the two others: better / equal / behind
(partial = present but weaker; counted as behind unless the difference is cosmetic).

| # | feature | ArchivesSpace PUI | AtoM | archives-lite | evidence | note |
|---|---|---|---|---|---|---|
| 1 | Full-text keyword search | yes (Solr, `q.op=AND`) | yes (Elasticsearch) | **equal**: all words must occur (AND), over title, date, notes, identifier, agent and subject names | AS config-defaults.rb l.86; search.js `run()`; the prototype log (not published) 4h: 辞職 gives 115 hits on both sites for the 33k-record repository | Client-side; see #36 for cost and #39 for JavaScript |
| 2 | Japanese / CJK search quality | weak: StandardTokenizer, no CJK analyser; measured 0 hits for partial katakana (アルバ), false hits for reversed words (真写) | weak (inferred): `standard` tokenizer, no Japanese/CJK analyser among the per-language analysers | **better**: substring and order-aware; old/new kanji folded (320 pairs) | AS solr/schema.xml l.194, 201; the prototype log (not published) 2026-12-09 table; AtoM search.yml l.38-99 (no cjk/kuromoji); kanji-variants.md; simulation: 東京帝國大學 finds 1,713 records written in new forms | AtoM behaviour not measured: **unverified** |
| 3 | Advanced search (fields, boolean, NOT, phrase) | yes | yes (advancedSearchComponent) | **equal** since 2026-12-11 (was behind): five fields, OR, NOT, phrase; no brackets | AS shared/_search; AtoM informationobject/actions/advancedSearchComponent.class.php; search-query.js | See search-index.md |
| 4 | Facets | yes (repository, type, creator, subject, language ...) | yes (more types: place, genre, media type, language ...) | **equal** for this data: level, repository, collection, name, subject, with chips | the prototype log (not published) 4h; search.js | No language, place, genre facets (no such fields) |
| 5 | Sort results | yes (relevance, title, year, identifier) | yes | **equal**: same four keys | the prototype log (not published) 4h | |
| 6 | Date range filter | yes, works alone | yes | **behind (partial)**: works only with a search word on sites with more than 4 shards (33k set: 34) | search.js l.18 `ALL_SHARDS = 4`, l.492-494 | Breaks `/timeline/` links (`#q=&from=Y&to=Y`, lib/timeline.ts l.47) on large sites. Also: the home histogram (aspace theme) links to a word search `#q=1870`, whose hits differ from the bar's count (1870: bar 23, word search 52, range 46; 1968: 371 / 474 / 726) |
| 7 | Search within one collection | yes (`resources/:id/search`) | yes (**unverified** detail) | **equal**: box above the tree, `in=` filter; empty query in a scope asks for a word | AS routes.rb; the prototype log (not published) "search within a collection" | |
| 8 | Browse all records (empty search) | yes | yes | **equal**: tree order, 50 per page, downloads only the needed shard | the prototype log (not published) "empty search lists everything" | |
| 9 | Collection tree beside a record | yes (sidebar, resizable) | yes (sidebar treeview) | **equal**: lazy per-node JSON, path opened, 200 rows per node with "show more" | tree.js; the prototype log (not published) "public collection tree" | No drag-to-resize |
| 10 | Whole-collection view (scroll through all components) | yes (Collection Organization, infinite scroll) | yes (full-width treeview) | **behind (partial)**: children listed 50 per page on the parent's page | AS routes.rb `collection_organization`; AtoM fullWidthTreeViewAction.class.php; the prototype log (not published) 4j-b | |
| 11 | Record page with inherited context | yes (record_inheritance) | partial (reference code inheritance, "part of") | **equal**: breadcrumb, ancestors as 収録先, inherited dates/extent/creator/notes labelled "<level>から:" | AS config-defaults.rb l.419; RecordBody.astro l.32-73; /records/22767/ shows "シリーズから: 1754 点" | |
| 12 | Stable URL for every record | yes (numeric URIs; optional slugs and ARKs) | yes (slugs) | **behind (partial)**: static hosting gives every record `/records/<id>/`; Cloudflare mode above 19,000 files gives leaves only `#r<id>` anchors on the parent's paged list, and a later mode switch changes URLs | AS config-defaults.rb l.717, 740; data.ts leaf-page budget; the prototype log (not published) "own pages and Cite" | No ARK/DOI support |
| 13 | Agent pages | yes (several names, dates, bioghist, relations, functions, linked records, paged) | yes (full ISAAR(CPF)) | **behind**: name, kind, dates, note, authority URI, linked records paged 20; agents themselves are not search results (filter box on the index only) | AS agents/show partials (aspace-gap-audit.md A); the prototype log (not published) 4j-a, 4j-d | Data model limit, not only display |
| 14 | Subject pages | yes | yes (also places, genres) | **equal**: paged linked records, filter, plus a subject cloud | the prototype log (not published) 4j-a; timeline-cloud.md | No term types |
| 15 | Repository pages (contact, details, holdings) | yes | yes (ISDIAH, contact, map) | **behind**: repository only as a facet and a card label | AS routes.rb `repositories#show`; the prototype log (not published) 4j-c | |
| 16 | Collections list | yes (10/page, 6 sorts, facets) | yes | **behind (partial)**: 24/page, same 6 sorts, no facets | the prototype log (not published) 4j-c | |
| 17 | Image display | representative image linking out | reference image, thumbnails, carousel (imageflow) | **equal**: inline images; per-collection digital materials grid with thumbnails | AS shared/_digital, _representative_file_version_record; AtoM digitalobject/templates/_showImage.php, _imageflow.php; pages/digital/[id].astro | the 33k set has no images; checked with a small sample only |
| 18 | IIIF Presentation manifests published | not found in v4.2.1 public code (**unverified**) | not found (code search "iiif": 0 hits) | **better**: Presentation 3 manifest per record with images, `<link rel=alternate>` | apps/public/dist/iiif/3/2/manifest.json (4 canvases, 1200x1600); the prototype log (not published) 4k | No IIIF Collection yet |
| 19 | Embedded deep-zoom / IIIF viewer | v4.2.1: no; master (v5.0.0-RC1, 2026-12-08): UV/Mirador iframe for a file version that is a manifest | no in core | **behind (vs AS 5.0)**: link "Mirador で開く" to projectmirador.org; no image service, no zoom tiles | AS master public/app/views/shared/_iiif_embed.html.erb; records/2/index.html | Embedding a viewer adds a large external dependency (Endings 4.3) |
| 20 | PDF / audio / video playback | links to file versions | yes (audio, video, text components; derivatives) | **equal**: `<object>` PDF, `<audio>`, `<video>`, YouTube (nocookie) / Vimeo (dnt) | AtoM digitalobject/templates/_showAudio.php, _showVideo.php; media.md | Not checked in a browser (media.md) |
| 21 | Search inside PDF text | no | yes (pdftotext, QubitDigitalObject.php) | **behind** | gh code search `pdftotext` in artefactual/atom | |
| 22 | Cite this record | yes (modal; non-JS fallback, `POST /cite`) | not found (preferred-citation note only; **unverified**) | **equal**: citation on every record page, access date and copy button by cite.js | AS cite_controller.rb; Cite.astro; /records/22767/ | |
| 23 | Request / reading-room request | yes (form, e-mail) | not in core (**unverified**) | **behind**: none, no contact link | AS routes.rb `fill_request`, config-defaults.rb l.607, 620-647 | |
| 24 | Bookmarks / clipboard / cart | no | yes (clipboard, export from it) | **behind (partial)**: recently viewed records in the ⌘K palette (aspace theme, localStorage) | AtoM modules/clipboard; palette.js | |
| 25 | Print / PDF of a finding aid | yes (`POST resources/:id/pdf`) | yes (generate finding aid, PDF/RTF, public setting) | **behind**: print CSS in the aspace theme only; no one-document finding aid | AS routes.rb; AtoM generateFindingAidAction.class.php, settings `publicFindingAid`; aspace.css l.213 | |
| 26 | EAD export | via OAI-PMH `oai_ead` (no download route in PUI routes) | yes (EAD 2002 per description) | **equal**: EAD3 file per collection, linked from every record page | AS backend/app/lib/oai/ead_format.rb; pages/ead/[id].xml.ts; /ead/26.xml 97 KB | EAD3 output not validated against the schema (**unverified**); rico-converter needs EAD 2002 |
| 27 | Other formats (MARC, MODS, DC, EAC-CPF, CSV) | MARC, MODS, DC, DCTERMS via OAI | DC, MODS, EAC-CPF, SKOS, CSV | **behind**: CSV (CSV builds, `/data/`) and MARCXML per collection (`/marc/<id>.xml`, 2026-12-11) | AS backend/app/lib/oai/*_format.rb; AtoM plugins sfDcPlugin, sfModsPlugin, sfEacPlugin, sfSkosPlugin; cb-pages.md | |
| 28 | RiC-O export | no | no | **better**: Turtle per collection, terms checked against RiC-O 1.1 | the comparison log (not published) 2026-12-10 (RiC-O check); rico-mapping.md; /rico/26.ttl 187 KB | |
| 29 | OAI-PMH | yes (5 formats) | yes (oai_dc, oai_ead) | **behind**: none (planned as a static repository plus a small Worker) | AS config-defaults.rb `enable_oai`; AtoM plugins/arOaiPlugin; TODO.md 4k-next | |
| 30 | API | backend REST (login) | REST API plugin (API key) | **behind (partial)**: no query API; static JSON (search index, tree, names), EAD, RiC-O, IIIF are open without a key | AtoM plugins/arRestApiPlugin | |
| 31 | Interface languages | 11 locales incl. ja, switcher | 51 locales, switcher, translated descriptions | **behind**: one language per build; page chrome and search.js strings are Japanese only; English labels exist in core | AS public/config/locales; AtoM apps/qubit/i18n; site.ts `ui`; search.js l.289, 436, 465; TODO.md l.6 | |
| 32 | Accessibility | skip links (shared/_skipnav) | skip link (apps/qubit/templates/_header.php) | **behind (partial)**: `lang`, landmarks with labels, one h1 and h2 per field, `:focus-visible`, disclosure buttons with aria-expanded, alt text on images; **no skip link**; no automated or manual audit | Base.astro; site.css l.21; RecordBody.astro l.122 | No WCAG conformance statement found for any of the three (**unverified**) |
| 33 | Mobile layout | Bootstrap, responsive | Bootstrap 5 theme, responsive | **equal (partly unverified)**: responsive CSS; tree checked at 420 px | seo.md; the prototype log (not published) tree entry | 360/768 px not checked in a browser |
| 34 | SEO | schema.org JSON-LD (shared/_metadata); no sitemap in core (code search) | sitemap task (lib/task/tools/sitemapTask); no schema.org (code search: 0) | **better**: canonical, OGP, JSON-LD (ArchiveComponent/Collection + BreadcrumbList), robots.txt, sitemap (37,664 URLs on the 33k set) | seo.md; dist-33k-aspace/sitemap-1.xml; records/22767 has 2 JSON-LD blocks | |
| 35 | Page delivery | page assembled per request (Rails + Solr) | per request (PHP + MySQL + ES) | **better**: plain files. Local TTFB about 1 ms (python http.server, not production). Leaf record 8.4 KB (2.6 KB gzip); 50-child page 43 KB (4.4 KB gzip); CSS 48 KB (9.7 KB gzip); home (aspace theme) 60 KB (10 KB gzip) | `curl -w` on 127.0.0.1:4331; gzip -9 of the files | AS/AtoM page times not measured (**unverified**); production behind Access, not measured |
| 36 | Search payload | server returns one page of results | same | **behind on large sites**: first search fetches meta.json, 608 KB gzip in the static build (2.4 MB raw, almost all of it the `tree` map of 33,360 pages), 324 KB in the Cloudflare build; then 129 KB (地質図) to 1.37 MB (大学, any year such as 1871: all 34 shards) | simulation on dist-33k-aspace/search-index: 辞職 437 KB + meta; 写真 940 KB; 真写 46 KB | Small sites: meta 2 KB. Not checked on real phones |
| 37 | Hosting and maintenance | Java 17/21, MySQL, Solr; at least 1 GB RAM, 2 GB recommended | nginx, PHP 8, MySQL, Elasticsearch, memcached; Artefactual's demo VM: 2 vCPU, 7 GB RAM, 50 GB disk | **better**: any static host; the 33k set builds 9,673 files (Cloudflare mode, free tier) or 41,729 files (static); no OS/JVM/Solr/ES to patch | tech-docs administration/getting_started.mdx l.35-82; atom-docs installation/requirements.rst l.44-51; the prototype log (not published) "hosts other than Cloudflare" | |
| 38 | Privacy | session cookie (**unverified**); `pui_block_referrer` | session cookie; Google Analytics setting and cookie notice in core | **better**: no cookies, no analytics; localStorage only for the palette's recent list; video embeds no-cookie/dnt | AS config-defaults.rb l.145, 554; AtoM settings.yml `google_analytics`, `privacy_notification`; grep of public/*.js | |
| 39 | Works without JavaScript | server-rendered; search works | server-rendered; search works | **behind for search**: record pages, browse lists, pagers, citation text work; search shows a noscript note; tree and name filter are hidden | search.astro l.14; tree.js; name-filter.js | AS/AtoM tree views need JS (**unverified**) |
| 40 | Longevity (Endings principles) | needs a running stack; data survives by export | same | **better**: plain HTML, open formats shipped (EAD3, RiC-O, IIIF, CSV), version and build date in every footer, no query strings | Base.astro footer; base-path.md (works under any sub-path) | |
| 41 | Containers / physical location inventory | yes (inventory tab, top containers) | yes (physical storage, inventory) | **behind**: no containers in the model | AS routes.rb `inventory`; AtoM informationobject/actions/inventoryAction.class.php | |
| 42 | Other entity browses (accessions, classifications, functions, places, institutions) | accessions, classifications | functions (ISDF), places, institutions | **behind**: none | AS routes.rb; AtoM plugins sfIsdfPlugin, sfIsdiahPlugin | Low value for small archives |
| 43 | Visual discovery (year histogram, timeline, subject cloud) | no (**unverified**) | no (**unverified**) | **better**: home histogram (aspace theme), `/timeline/`, `/subjects/cloud/`, no script | timeline-cloud.md; pages/index.astro | See #6 for the count mismatch |
| 44 | Quick find / autocomplete | not found (**unverified**) | autocomplete on the search box | **equal**: ⌘K palette over titles, names, subjects (aspace theme) | AtoM informationobject/actions/autocompleteAction.class.php; palette.js | palette.json 2.6 MB raw at 33k-record size, fetched on first open |

### Summary

Of 44 rows: **better 9, equal 14, behind 21** (partial rows counted as behind).

- Better: Japanese search (#2), IIIF manifests (#18), RiC-O (#28), SEO (#34), page delivery (#35),
  hosting and maintenance (#37), privacy (#38), longevity (#40), visual discovery (#43).
- Equal: the core of looking things up: keyword search, facets, sort, search within a collection, browsing all
  records, the collection tree, inherited context, subject pages, images, PDF/AV, citation, EAD, mobile, quick find.
- Behind: what a server gives cheaply (advanced search, date range alone, OAI-PMH, API, request forms, PDF finding
  aids, clipboard, search without JavaScript), what the data model lacks (rich agents, repositories,
  containers, other entity types), and two weaknesses of the static design at large size (search payload,
  leaf URLs in Cloudflare mode). Multilingual UI and a skip link are simply not done yet.

So the honest answer is: for a person who searches, browses a hierarchy and reads a description, archives-lite is
equal and in Japanese search better; it is not yet equal as a full public service (requests, PDF finding aids,
harvesting, English interface). Most of the "behind" rows are cheap; the data-model rows are not.

### Gaps worth closing, in order

1. **Search payload (#36).** Remove the `tree` map from meta.json (2.4 MB raw); send the ancestor titles with
   each shard, or put the map in its own file fetched only for the collection facet and the `in=` scope.
   First search drops from about 0.6 MB to a few KB of meta. Effort: 0.5-1 day.
2. **Date range without a word; histogram and timeline links (#6, #43).** Add year keys (e.g. `y1871`) to the
   key files so a range-only query fetches only shards holding those years; point the home histogram at
   `from=Y&to=Y` so its counts match what the link shows. Effort: 1 day.
3. **Interface language (#31).** Move `ui` strings and search.js/tree.js messages to the core label table,
   build `/en/` alongside the Japanese site, add a switcher. Effort: 1-2 days.
4. **OAI-PMH (#29, #27).** Static repository files plus a Worker for `/oai` (already designed in TODO 4k-next);
   brings DC for free, MODS/EAD2002 later. Effort: 2-3 days.
5. **Printable finding aid (#25).** One HTML page per collection with the whole hierarchy and print CSS for both
   themes (could also be the non-paged "whole collection view" of #10); browsers then save it as PDF.
   Effort: 1 day (large collections need a size cap).
6. **Repository page with contact and a request link (#15, #23).** Static page per repository (name, address,
   e-mail) and a `mailto:` "ask about this record" link carrying the citation. No form, no server. Effort: 0.5 day.
7. **Skip link and an accessibility check (#32).** Add a skip link; run axe or Lighthouse on five page types and
   fix what it finds. Effort: 0.5 day.
8. **Search without JavaScript (#39).** Keep the noscript note but link it to the collections, agents, subjects
   and timeline pages, which work without script. Full no-JS search would need a server. Effort: 1 hour.
9. **Leaf URLs in Cloudflare mode (#12).** Recommend static hosting for large sites, or serve leaf pages from R2,
   or make the 404 page redirect `/records/<leaf>/` using the tree files. Effort: 1-2 days.
10. Later, data-model work: richer agents (EAC-CPF fields and export), containers, deep-zoom viewer with
    level-0 tiles, PDF text in the index. Effort: several days each.

### Claim candidates

Claim candidate: for Japanese archival description, an in-browser substring index over a static site finds what
ArchivesSpace's default Solr misses (partial katakana) and avoids its false hits (reversed kanji pairs), while
matching its hit count where both work (辞職: 115 = 115 on the 33,360-record test repository).
Evidence: the prototype log (not published) 2026-12-09 (search table) and 2026-12-10 (4h); this entry #1-2.

Claim candidate: a static public finding aid reaches parity with ArchivesSpace PUI and AtoM on the core lookup
tasks (14 equal rows) and exceeds both on Japanese search, structured data for search engines, RiC-O, privacy and
hosting cost, with no server process (against at least 1-2 GB RAM with Java, MySQL and Solr, or a 7 GB VM with
PHP, MySQL and Elasticsearch). Evidence: this table, rows marked better/equal, with their sources.
Limit: AtoM's Japanese behaviour and both systems' page times were not measured.

Claim candidate: neither ArchivesSpace (v4.2.1, v5.0.0-RC1) nor AtoM (2.10.2) exports RiC-O in core;
archives-lite does from the same static build. Evidence: the comparison log (not published) 2026-12-10 RiC-O check; #28.

### Not verified

- Any measurement on a running ArchivesSpace or AtoM (no local instance today): page times, cookies, behaviour
  without JavaScript.
- AtoM Japanese search (inferred from search.yml), AtoM search within a collection, cite and request features.
- Whether ArchivesSpace generates IIIF manifests anywhere outside public/ (code search only).
- WCAG conformance claims of either system; our own pages were not audited with a tool.
- Mobile layouts at 360/768 px; search payload on real phones (simulation only).
- EAD3 schema validity of our export.
- Production TTFB on Cloudflare (sites are behind Access); local figures come from python http.server.

2026-12-10: edited for the public release (test-data names and local paths removed).

## 2026-12-11

The "behind" rows were checked again against the current code (reading the source, not a new test).

- Closed since 2026-12-10: date range alone (#6), repository page (#15), printable finding aid (#25), export formats
  (#27), OAI-PMH (#29), skip link (#32), containers (#41). Payload (#36) improved, see search-index.md.
- Still behind, possible on a static site: interface language (#31), advanced search (#3), agent pages (#13), filters on
  the collections list (#16), embedded viewer (#19, only against ArchivesSpace 5.0), PDF text search (#21, only against AtoM).
- Still behind because the site is static: request form (#23, now a mailto link), query API (#30), search without
  JavaScript (#39).
- The comparison page of the docs had none of these except the query API. Added, with a new reason "Not built yet".

Later on 2026-12-11: the embedded viewer (#19) is built (iiif.md). The interface language (#31) was dropped by the user's decision.

Later still on 2026-12-11: advanced search (#3) is built (search-index.md), so its row left the comparison page.
