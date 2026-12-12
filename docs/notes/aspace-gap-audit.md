# ArchivesSpace v4.2.1 vs archives-lite: screen-by-screen gap audit (2026-12-10)

Sources: ASpace tag v4.2.1 (public/config/routes.rb, public/app/views, frontend/config/routes.rb, frontend/app/views, backend job_runners). archives-lite: apps/admin (worker/index.ts, src/pages, migrations 0001-0002), apps/public (src/pages, public/search.js, public/tree.js), packages/core.
Status: has / partial / no. "has" only where code was found. "#n" = row n of the 22-row table in the comparison log (not published). Not clicked through live; no live ArchivesSpace was used.
Note: the public tree (tree.js, tree/[id].json.ts, records/[id].astro) is uncommitted in the working tree (TODO 4e); counted as "partial (in progress)".

## A. Public interface

| feature | where in ArchivesSpace | archives-lite status | in comparison log |
|---|---|---|---|
| Welcome page: search box with scope (all / collections / digital) and field (full record, title, creators, subjects, notes, identifier) | welcome/show, shared/_search | partial: one box, all-text only (apps/public/src/pages/search.astro, public/search.js) | #10 (partly) |
| Welcome page: branding text, repository badges, counts of records by type | welcome/show, repositories/_badge | partial: collection list grouped by repository (pages/index.astro); no intro text, no counts | NEW |
| Top navigation: Repositories / Collections / Digital Materials / Accessions / Subjects / Names / Classifications / Search (each hideable via pui_hide) | shared/_navigation | partial: Collections / Names / Subjects only (layouts/Base.astro) | NEW (nav subset) |
| Repositories list + repository page (details, contact, per-type counts, search within repository) | repositories/index, show, _repository_details | partial: repository only as a heading on index (pages/index.astro rootsByRepository); no page, no contact/details | #1 |
| Collections list (browse) with sort, paging, facets | resources/index | partial: all roots listed unpaged on the front page (pages/index.astro) | #2, #10 |
| Collection overview page (finding aid view): identifier, dates, extent, abstract, scope, arrangement, access, etc. | resources/show, shared/_record_innards | has: RecordBody.astro (fixed fields, empty ones hidden) | #9 |
| Collection tab "Collection Organization" (hierarchical tree + record pane, infinite scroll) | resources/infinite, shared/_infinite_tree | no: tree is a sidebar box only (see next row); no full-collection hierarchical view | NEW (user-noted 12-10, not in table) |
| Collection tree beside each record (lazy, path to current open) | shared/_children_tree, resources/tree_* | partial: in progress, uncommitted (public/tree.js, pages/tree/[id].json.ts, records/[id].astro); not deployed | NEW (user-noted 12-10) |
| Tabs: Overview / Collection Organization / Container Inventory / Digital Materials | resources/_resource_alltabs | no | NEW (inventory = #4) |
| Container Inventory (numeric list of boxes/containers of a collection) | resources/inventory, containers/show | no (no containers) | #4 |
| Digital Materials tab (all digital objects of a collection) | resources/digitized | no | NEW |
| "Search within this collection" box + record-page "search in" | shared/_search_collection_form, resources/search | no: global search only; result row shows no collection filter (public/search.js) | NEW |
| Record page for components (archival_object) with ancestors breadcrumb | objects/show, shared/_breadcrumbs | partial: breadcrumb has; leaves have no own page, shown as an anchor on parent page (records/[id].astro hasOwnPage) | #3 |
| Children listing / pagination of children of a node | resources/infinite, shared/_children_tree | partial: all children listed on parent page, no paging (records/[id].astro) | #2 |
| Notes: ~30 types shown in grouped accordion (scope, arrangement, bioghist, custodial, access, use, related materials, separated, preferred citation, etc.) | shared/_multi_notes, _single_note, _note_* | partial: 6 fixed fields + free notes (RecordBody.astro FIELDS) | #9 |
| Dates (several, with type/label) | shared/_dates | partial: one date_expression (RecordBody) | #8 |
| Extents (several, portion whole/part) | record_innards | partial: one text field | #8 |
| Languages and scripts of material | shared/_languages | no (no field in packages/core/src/model.ts) | NEW (small) |
| Finding aid data (title, author, language, sponsor, status, revision) | resources/_finding_aid | no | NEW (low) |
| Agents list on record (creator vs other roles) | shared/_agents_list | has: RecordBody.astro (creator/subject/source) | - |
| Subjects list on record | shared/_subjects_list | has: RecordBody.astro | - |
| Classifications on record + classification pages/tree | classifications/show, related_listing | no | #21 |
| Related accessions / related resources | resources/_related_accessions | no | #7 |
| Linked digital objects on record; file versions (several URLs, representative file) | resources/_linked_digital_objects, digital_objects/_additional_file_versions | partial: images shown inline, other files as links (RecordBody files block); no file versions or representative image | #19 (viewer) |
| Digital object page: its own tree of components, file versions, embedded viewer | objects/show, digital_objects/tree_* | no (digital objects have no components or own page) | NEW |
| Container(s) / top containers on record, container listing page | shared/_present_list containers, containers/show | no | #4 |
| External documents (links with titles) on record | _present_list_external_docs | no (digital_objects with url only, no title+URL "external document") | NEW (low) |
| Deaccessions | record_innards | no | NEW (low) |
| Rights statements / metadata rights declarations | _metadata_rights_declarations | no | #21 |
| Repository details accordion on record (name, contact, hours) | repositories/_repository_details | no | #1 |
| Page actions: Cite (modal with citation text, ARK/URL) | cite/show, shared/_cite_page_action, POST /cite | no | #20 |
| Page actions: Request (reading-room request form, email via request_mailer) | requests, shared/_request_form, POST /fill_request | no | #20 |
| Page actions: Print / save as PDF of finding aid | pdf/*, POST resources/:id/pdf | no | #14 |
| Page actions: Staff-only "edit" link from public | shared/_staff_link_action | no (not needed: separate apps) | NEW (low) |
| Search results page: relevance, filters, sorting (title, date, identifier, relevance), page size, paging | search/search_results, shared/_sorter, _pagination | partial: client-side substring search, max 200 hits, no sort, no paging (public/search.js LIMIT=200) | #10 |
| Facets (repository, type, creator, subject, level, language, format, date range) with "filtered by" chips | shared/_facets, _only_facets | no | #10 |
| Search within results / date range filter (from year, to year) | shared/_facets | no | #10 |
| Advanced search (field + boolean rows, date range) | shared/_search (advanced) | no | #10 |
| Search scoped to type: collections / digital objects / accessions / names / subjects | search + per-type index pages (resources/objects/accessions/subjects/agents search routes) | partial: one index across records only; agents and subjects are browse lists with no search | NEW |
| Browse Names (agents) list with facets/sort/paging | agents/index | partial: list only (pages/agents/index.astro), unpaged? (static, all) | #2, #10 |
| Agent page: names (several, parallel), dates, notes (bioghist, general context, legal status, mandate, structure), gender, functions/occupations/places/topics, languages, related agents, SNAC link, linked records list with paging | agents/show + partials | partial: name, kind, dates, description, authority URI, linked records (pages/agents/[id].astro) | #12 |
| Browse Subjects list; subject page with terms, linked records | subjects/index, show, _terms | partial: list + page with linked records (pages/subjects/*) ; no term types, no facets | #10, #11 |
| Accessions browse and pages | accessions/* | no | #7 |
| Digital objects browse (all, with thumbnails) | objects/index (digital_object) | no | NEW |
| Classifications browse | classifications/index | no | #21 |
| Repository-specific URLs and slugs (human readable URLs), ARK identifiers | use_human_readable_urls, arks_enabled routes | no (numeric ids; /records/<parent>/#r<id>) | NEW (low) |
| Language switcher (UI locales, de/en/es/fr/ja ...) | shared/_language_select, POST /locale | no (one site language, lang from site.ts) | NEW (low) |
| Persistent identifier / "Permalink" copy, "Identifier" badge (idbadge) | shared/_idbadge | partial: identifier shown; no permalink widget | NEW (low) |
| Footer: version, links | shared/_footer | has: version/built/exported date (layouts/Base.astro) | - |
| Skip-nav, accessibility landmarks | shared/_skipnav | partial: aria labels on nav/search; no skip link | NEW (low) |
| Not-found / error pages | error/*, not_found | has: pages/404.astro | - |
| Public REST API (backend routes via PUI) / OAI-PMH endpoint | backend /oai, PUI uses solr | no (public site is static JSON for search/tree only) | #15, #22 |
| EAD export of a collection from public page | resources "download EAD" (EAD2002) | has (EAD3): "download" link, pages/ead/[id].xml.ts | #14 |
| MARC / METS / DC export from public | exports (staff), PUI limited | MARCXML (pages/marc/[id].xml.ts, 2026-12-11); no METS, DC only by OAI-PMH | #14 |
| Access control per collection (publish / suppress at repo, resource, component, note, agent levels) | publish flags everywhere, "suppressed" | partial: published on record + repository + whole-tree switch (worker/index.ts publish-tree); not per note/agent/file-version | NEW (granularity) |
| Whole-site access limit (internal only) | n/a (PUI is public) | has: Cloudflare Access in front (apps/admin/worker/auth.ts; public can be put behind Access too) | - |

## B. Staff interface

| feature | where in ArchivesSpace | archives-lite status | in comparison log |
|---|---|---|---|
| Login, user session, "become user", forgot/reset password, user preferences (global / repo / per-user) | session#, users#, preferences# | partial: login by Cloudflare Access only; no preferences (worker/auth.ts) | #6 |
| Repository switcher in header (select current repo) | shared/_header_repository | partial: repository filter on home (pages/Home.tsx) | #1 |
| Home page: recent activity / "my records" / welcome shortcuts | welcome/index | partial: collection list (Home.tsx) | NEW (low) |
| Global search box + advanced search (field, boolean, date) | shared/_advanced_search, search#do_search | partial: trigram search, 200 hits, no fields/boolean (worker /api/search, pages/SearchPage.tsx) | #10 |
| Browse > Accessions | accessions#index | no | #7 |
| Browse > Resources (collections), filter, sort, columns, bulk select, CSV export of list | resources#index, search/_listing | partial: list with filter and paging (Home.tsx, ListFilter.tsx, Pager.tsx); no sort, no CSV, no bulk select | #2, #17 |
| Browse > Digital objects | digital_objects#index | partial: files only inside a record (RecordPage.tsx files block); no browse | NEW |
| Browse > Subjects | subjects#index | has (list, paging, filter): pages/Subjects.tsx | - |
| Browse > Agents (person / family / corporate / software) | agents#index | partial: list; 3 kinds (no software) (core AGENT_KINDS, pages/Agents.tsx) | #12 |
| Browse > Container profiles | container_profiles | no | #4 |
| Browse > Locations; Create location (single / batch); location profiles; space calculator | locations, location_profiles, space_calculator | no | #4 |
| Browse > Events (accession, deaccession, cataloged, etc.) | events | no | #21 |
| Browse > Collection management records | collection_management | no | NEW |
| Browse > Classifications / terms (tree) | classifications, classification_terms | no | #21 |
| Browse > Assessments; Manage assessment attributes | assessments, assessment_attributes | no | #21 |
| Browse > Background jobs (status, log, results, cancel) | jobs#index/show | no (imports are CLI scripts: scripts/import-*.mjs) | NEW |
| Create > Accession (full form: dates, extents, linked agents, provenance, rights, instances ...) | accessions/_form | no | #7 |
| Create > Resource (collection) | resources/_form_container | has (basic): POST /api/records (Home.tsx) | - |
| Create > Digital object (own record with file versions and component tree) | digital_objects | partial: files attached to a record (worker /api/records/:id/files, /links); not independent objects | NEW |
| Create > Subject / Agent (4 types) / Container profile / Location / Event / Classification / Assessment | respective #new | partial: subject (create only), agent (3 kinds) (Subjects.tsx, Agents.tsx; worker POST /api/subjects, /api/agents) | #11, #12 |
| Create > Background job: import (EAD, MARC, CSV, ASpace JSON...), report, find-and-replace, print to PDF, container labels, generate ARKs/slugs, trim whitespace, resource duplicate, top-container linker, bulk archival object updater | jobs/new, job_runners/*.rb | no | #13, #16, NEW (find-and-replace, whitespace trim) |
| Resource edit: Basic info (title, identifier 4-part, level, language, repository processing note, publish, restrictions flag, suppress) | resources/_form_container.html.erb | partial: title, identifier (single), level, publish (RecordPage.tsx fields) | #9 |
| Resource edit: Languages / Dates (several, begin/end, certainty, era, calendar) / Extents (several, type, portion) | form lines 49-51 | partial: one date_expression + date_begin/end; extent single text | #8 |
| Resource edit: Finding aid data (title, author, description rules, language, sponsor, edition, series, revision statements) | form line 53-89 | no | NEW (low) |
| Resource edit: Related accessions | line 95 | no | #7 |
| Resource edit: Agent links (role, relator, title, terms) | line 96 | partial: link with role creator/subject/source; no relator/terms (worker POST /api/records/:id/agents) | #12 |
| Resource edit: Subject links | line 97 | has: worker /api/records/:id/subjects | - |
| Resource edit: Notes (30+ types, multipart, sub-notes, per-note publish, labels) | notes/form | partial: fixed fields + one free `notes` text | #9 |
| Resource edit: External documents | line 99 | no | NEW (low) |
| Resource edit: Rights statements / metadata rights declarations | lines 100-101 | no | #21 |
| Resource edit: Instances (container + location, digital object link, sub-containers) | line 102 | no (digital_objects hold files/URLs, not container instances) | #4 |
| Resource edit: Deaccessions | line 103 | no | NEW (low) |
| Resource edit: Collection management (processing status, hours, priority, plan) | line 104 | no | NEW (low) |
| Resource edit: Classifications; User-defined fields; External IDs; Slug / ARK | lines 105-107, shared/_slug, _ark_editor | no | #21, NEW |
| Archival object edit (component) with same subrecords | archival_objects/ | partial: same form for all levels (RecordPage.tsx) | - |
| Level values and extra enums (container types, extent types, date labels, relators, etc.) editable by admin | enumerations (list/merge/delete/set default) | no (levels and roles fixed in packages/core/src/model.ts) | NEW |
| Tree pane on resource page: expand, drag-and-drop reorder, multi-select, move between parents, indent/outdent | resources#tree_*, shared/_largetree, _infinite_tree | partial: lazy tree (components/Tree.tsx) + up/down buttons + "move to id" (RecordPage.tsx) | #18 |
| Tree toolbar: Add child, Add sibling, Rapid Data Entry (grid), Enable reorder, Load all | shared/_component_toolbar, _rde | partial: add child (title only); no sibling button, no grid | #17 |
| Rapid Data Entry (spreadsheet-like entry of many children) + RDE templates | resources#rde, rde_templates | no | #17 |
| Bulk Import from spreadsheet (CSV/XLSX templates, resource-level) and bulk_import_templates download | resources/_bulk_import_form, bulk_import_templates | no (scripts/import-tree.mjs reads JSON only) | #13 |
| Bulk archival object updater (download spreadsheet, edit, re-upload) | bulk_archival_object_updater | no | #13, #17 |
| Batch operations from list: delete, merge, publish/unpublish, transfer, move | batch_delete#, resources#merge, #transfer | partial: publish-tree for a whole subtree only (worker POST /api/records/:id/publish-tree); delete one at a time, refuses records with children | #17 |
| Merge records (resources, subjects, agents, digital objects, top containers) | resources#merge, subjects#merge, agents#merge (preview) | no | #11 |
| Transfer a resource to another repository | resources#transfer, repositories#transfer | partial: change repository of a root (repository select in RecordPage.tsx line ~399; PATCH records) | #1 |
| Duplicate a resource | exports#resource_duplicate | no | NEW (small) |
| Suppress / unsuppress record | resources#suppress | no (published flag only) | NEW (low) |
| Delete record (with dependency check "models in graph") | resources#models_in_graph, delete | partial: delete refuses if has children (RecordPage.tsx hasChildren) | #17 |
| Revision / audit info: created_by, last_modified_by, lock_version conflict check, record history | audit_info cells; lock_version | no: timestamps only (migrations/0001_init.sql) | #5 |
| Concurrent edit warning ("updated by another user", update_monitor poll) | update_monitor#poll | no | #5 |
| Form validation messages, required fields, defaults templates ("Default values" per record type) | */defaults, shared/_form_messages | partial: required title only; no defaults | NEW (small) |
| Export: EAD (2002, with options), EAD3? / MARC21 / PDF / container labels / container template CSV / digital object template CSV | exports#download_ead, download_marc, print_to_pdf, container_labels | partial: EAD3 only (RecordPage.tsx exportEad; core/ead3.ts) | #14 |
| Export for digital objects: METS, MODS, DC; agents: EAC-CPF, MARC authority | exports#download_* | no | #14 |
| Reports (list reports: accession, location, container, subject, user list, record counts ...; custom report templates) | jobs/report_partials, custom_report_templates | no | #16 |
| Repository management: create/edit repositories, repository fields (name, code, contact, URL, agent) | repositories/ | partial: code, name, published (pages/Repositories.tsx) | #1 |
| Repository: reorder/rename repository, delete repository records (reset) | repositories#reorder, delete_records | no | #1 (low) |
| User management: users, groups, permissions per repository, activate/deactivate, manage access screen | users/, groups/ | no (Cloudflare Access: who may enter; no roles) | #6 |
| Preferences (default repository, tree display, browse columns, note order, etc.) | preferences/ | no | NEW (low) |
| Plugins menu / plugin extension points (e.g. IIIF viewer plugin on some sites) | navbar.plugins, Plugins | no (no plugin system) | #19 |
| Container tools: top containers browse, bulk update barcodes/locations/indicators, bulk merge/delete, container labels printing, extent calculator | top_containers/, container_profiles/, extent_calculator | no | #4 |
| Date calculator / extent calculator inside forms | date_calculator, extent_calculator | no | NEW (low) |
| OAI-PMH configuration (sets, record types) | oai_config | no | #15 |
| System info (versions, logs, DB status), site settings / header branding | system_info, site/_branding | no | NEW (low) |
| Linked record pickers ("linker") with type-ahead, create-in-place | shared/_linker, resources/_linker | partial: agent/subject type-ahead by name (RecordPage.tsx agentQ/subjQ); no create-in-place for subjects (agents yes?) | NEW (small) |
| Keyboard shortcuts | utils#shortcuts | no | NEW (low) |
| Help links / in-app documentation | link_to_help | no (partial: README only) | NEW (low) |
| File upload (images/PDF) stored and served | n/a (ASpace stores URLs only) | has: R2 upload + serving (worker POST /api/records/:id/files, GET /files/*) | ahead |
| Language of UI (staff) en/ja/others | locale files | has: ja/en toggle (apps/admin/src/i18n.ts) | - |

## C. Counts

Public table rows: 56; Staff table rows: 67; total 123 (including some "has"/"ahead" rows kept for contrast).
Rows whose last column contains NEW: public 20, staff 21, total 41 (some rows are NEW only for a sub-aspect and also cite an existing #).

## D. NEW items most relevant for a small photo-album archive with 2-3 editors (a small photo-album archive)

1. Collection tree beside each record and the "Collection Organization" tab (public) : in progress and uncommitted (4e); the full-hierarchy view is not planned.
2. Search within one collection (public and staff) : such an archive has several albums; users will want to search inside one.
3. Digital Materials browse (public: all photos of a collection, thumbnail grid; staff: browse of digital objects) : for a photo archive this is the main way in.
4. Digital object as an independent record (several file versions, representative image, caption/credit per file) : now files are only attached to a record; no representative image or file versions.
5. Background-job style batch tools: find-and-replace over many records and trim whitespace : cheap to build, big help when 2-3 people fix names in hundreds of captions.
6. Duplicate a record/collection and "Default values" for new records (e.g. default access note) : speeds up cataloguing similar albums.
7. Public page granularity: leaves have no own URL (only #r<id> anchors), no permalink/Cite : photos cannot be linked or cited individually.
8. Public search facets/sort are in #10, but "scope by type" (agents/subjects have no search at all) is NEW.
9. Configurable levels/roles (enumerations) : roles are fixed to creator/subject/source (core/model.ts); a photo archive needs photographer / donor / depicted person.
10. Cheaper but useful: languages/scripts of material, external documents (link + title), per-note publish : low priority.


2026-12-10: edited for the public release (test-data names and local paths removed).
