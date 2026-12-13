# OAI-PMH for harvesters

## 2026-12-10

Goal (TODO 4k-next, parity-audit gap #29/#27): let OAI-PMH 2.0 harvesters (aggregators, ArchivesSpace-style
tools, CORE, OAI-PMH clients) read the site, on plain static hosting as far as the protocol allows.

### What was built

- `apps/public/src/lib/oai.ts`, `src/pages/oai/[...path].xml.ts`, `oai/config.json.ts`, `oai/index.html.ts`
  (new files only). Every response a harvester could get is written as a file at build time.
- `apps/oai-worker/` (new): a Worker with no dependencies that turns `?verb=...` requests into one file fetch.
- Build switches (environment variables): `OAI=off` (no OAI files), `OAI_RECORDS=1` (GetRecord files),
  `OAI_PAGE_SIZE` (100), `OAI_ID_PAGE_SIZE` (500), `OAI_EAD_PAGE_SIZE` (1), `OAI_BASE_URL` (default
  `<site>/oai`; set it to the Worker URL), `OAI_ADMIN_EMAIL` (Identify needs one; default `webmaster@<host>`
  with a warning), `OAI_REPOSITORY_ID` (default the host name), `OAI_EAD_PREFIX` (default `oai_ead3`).

### The hard limit of static hosting

OAI-PMH requests are `GET /oai?verb=ListRecords&metadataPrefix=oai_dc`. A static host (GitHub Pages, S3 plus
CloudFront, plain Apache) serves files by path and ignores the query string, so it **cannot** answer any
request by itself: `?verb=Identify` returns the same thing as `/oai`. The files are therefore only the
content; something must map the request to the right file. Two ways:
(a) the Worker in `apps/oai-worker` (works in front of GitHub Pages);
(b) a rewrite rule on a server you control (snippets below). On GitHub Pages alone only (a) is possible.

### File layout (the contract between the build and the Worker or rewrite rule)

```
/oai/identify.xml  /oai/formats.xml  /oai/sets.xml  /oai/config.json  /oai/index.html
/oai/<prefix>/<records|identifiers>/<all|c<collection id>>/<page>.xml
/oai/<prefix>/get/<record id>.xml                          (OAI_RECORDS=1 only)
```
- `<prefix>` is `oai_dc` or `oai_ead3`. `all` is the whole repository, `c<id>` the set of one collection.
- resumptionToken is the file name without `.xml`: `oai_dc.records.all.2`. Page 1 has no token.
  Request to file: no token -> `<prefix>/<verb>/<set or all>/1.xml`; token `P.V.K.N` -> `P/V/K/N.xml`.
- `all` is paged in tree order; a set is paged separately, so each record appears in both lists (that is the
  price of answering `set=` without a server; only the last page of a list ends differently, so no shorter way
  exists: a token cannot tell a stateless server whether to continue into the next set).
- Identifier `oai:<host>:<record id>`; setSpec `c<collection id>`; ListSets lists every collection (one set each).
- Datestamp is the export date (YYYY-MM-DD) for every record; `granularity` is YYYY-MM-DD; `deletedRecord` no.

### Choices and why

- **`oai_ead3`, not `oai_ead`.** ArchivesSpace's `oai_ead` is EAD 2002 (namespace `http://www.loc.gov/ead/`,
  checked in `backend/app/lib/oai/ead_format.rb`). This site writes EAD3 (`http://ead3.archivists.org/schema/`).
  Serving EAD3 under the name `oai_ead` would make a harvester that expects EAD 2002 fail silently, so the honest
  default is a different prefix. `OAI_EAD_PREFIX=oai_ead` publishes EAD3 under the AS name anyway.
  A real `oai_ead` (EAD 2002) needs an EAD3 -> 2002 conversion (not written; also needed by rico-converter).
- **One datestamp, exact `from`/`until`.** Records keep their `updated_at`, but the site is rebuilt as a
  whole and a static file cannot filter. With one datestamp for all records the Worker can answer exactly: if
  `from > datestamp` or `until < datestamp` it returns `noRecordsMatch`, otherwise the full list (which is
  correct, because every record is inside the range). Cost: an incremental harvest after each rebuild
  fetches everything again. The rejected alternative, per-record `updated_at` plus the full list for any range,
  would break the protocol (records outside the range are returned). Rewrite rules on a plain server cannot
  look at `from`/`until`; they always return the full list.
- **EAD3 pages hold one collection each** (files are large); `oai_dc` pages hold 100 records.
- **GetRecord files are optional.** One file per record doubles the page count (below). Without them the
  Worker answers GetRecord with HTTP 501 and a plain-text reason (the protocol has no "unsupported" code);
  a harvester using ListRecords is not affected. Rejected: an id-to-page lookup file (33k lines) for the Worker.
- **Free-plan Worker.** No KV/D1. Each request makes 1 to 3 subrequests (config.json, the file, sometimes a HEAD)
  and streams the body without parsing it. config.json is cached 5 minutes inside the isolate.
- `<request>` in a static file echoes the arguments a first-page request carries without `from`/`until`
  (fixed text); a strict validator comparing the echo with the request would notice. Errors made by the Worker
  echo the real arguments.

### Dublin Core mapping (oai_dc)

title <- title; creator <- creator agents (else creator_note); subject <- subjects and subject agents;
description <- scope_content; publisher <- agency name; date <- date_expression (else begin/end);
type <- "Collection" for a top-level record, else the level; format <- extent; identifier <- identifier and the
record URL; language <- language codes; relation <- URL of the collection (for lower levels); coverage <- place;
rights <- access_conditions. Notes of the other ISAD(G) elements are not mapped (Dublin Core has no slot).

### Measured on a 33k-record ArchivesSpace test set (33,360 records, 700 collections; `HOSTING=static`, scratch build)

Without GetRecord files: **4,239 OAI files**, 119 MB of text (du; 4,240 files with config.json):
identify/formats/sets 3; oai_dc identifiers 67 (all) + 751 (sets); oai_dc records 334 + 982;
oai_ead3 identifiers 2 + 700; oai_ead3 records 700 + 700.
With `OAI_RECORDS=1`: **38,299 files** (+33,360 oai_dc get, +700 oai_ead3 get), 268 MB on disk (small-file overhead).
The build log prints the counts. The whole static build of this set takes about 40 s before this; OAI added a few seconds.
Cloudflare-hosted builds have the 20,000-file limit: 4.2k OAI files fit the 33k set (9.7k + 4.2k), `OAI_RECORDS=1` does not
(use `OAI=off` there, or static hosting). `data.ts`'s file estimate does not count OAI files (not edited here).

### How a harvester connects

- **Worker in front of GitHub Pages (or any static host).** Build with `OAI_BASE_URL=https://<worker>/ OAI_ADMIN_EMAIL=...`,
  deploy the site, set `STATIC_BASE` in `apps/oai-worker/wrangler.jsonc` to `https://<owner>.github.io/<repo>/oai`
  and `RECORDS=1` if GetRecord files exist, `wrangler deploy`. Harvester base URL = the Worker URL.
- **Rental server with Apache or nginx.** Build with `OAI_BASE_URL=https://<site>/oai`; add a rewrite (below).
  Base URL = `https://<site>/oai`.
- **Pure static hosting, no Worker, no rewrite.** Not harvestable by protocol; the files can still be fetched by
  a script that builds the paths itself (`/oai/oai_dc/records/all/1.xml`, then the token in each page).

nginx (inside `server { }`; no `from`/`until`/argument validation, full lists only):

```
location = /oai {
    set $oai "";
    if ($arg_verb = Identify)            { set $oai /oai/identify.xml; }
    if ($arg_verb = ListSets)            { set $oai /oai/sets.xml; }
    if ($arg_verb = ListMetadataFormats) { set $oai /oai/formats.xml; }
    if ($arg_verb = ListRecords)         { set $oai /oai/$arg_metadataPrefix/records/all/1.xml; }
    if ($arg_verb = ListIdentifiers)     { set $oai /oai/$arg_metadataPrefix/identifiers/all/1.xml; }
    if ($arg_resumptionToken ~ "^([A-Za-z0-9_]+)\.(records|identifiers)\.(all|c[0-9]+)\.([0-9]+)$") { set $oai /oai/$1/$2/$3/$4.xml; }
    if ($oai = "") { return 400; }
    rewrite ^ $oai break;
}
```
(`set=` needs a second case: `if ($arg_set ~ "^c[0-9]+$") { set $oai /oai/$arg_metadataPrefix/records/$arg_set/1.xml; }` after the
ListRecords line, the same for identifiers. `$arg_metadataPrefix` is not validated: restrict it with a `~ "^(oai_dc|oai_ead3)$"` test.
Not tested on a running nginx.)

Apache (`.htaccess` or vhost, mod_rewrite; untested):

```
RewriteEngine On
RewriteCond %{QUERY_STRING} (^|&)verb=Identify(&|$)
RewriteRule ^oai/?$ /oai/identify.xml? [L]
RewriteCond %{QUERY_STRING} (^|&)verb=ListSets(&|$)
RewriteRule ^oai/?$ /oai/sets.xml? [L]
RewriteCond %{QUERY_STRING} (^|&)verb=ListMetadataFormats(&|$)
RewriteRule ^oai/?$ /oai/formats.xml? [L]
RewriteCond %{QUERY_STRING} (^|&)resumptionToken=([A-Za-z0-9_]+)\.(records|identifiers)\.(all|c[0-9]+)\.([0-9]+)(&|$)
RewriteRule ^oai/?$ /oai/%2/%3/%4/%5.xml? [L]
RewriteCond %{QUERY_STRING} (^|&)verb=ListRecords(&|$)
RewriteCond %{QUERY_STRING} (^|&)metadataPrefix=(oai_dc|oai_ead3)(&|$)
RewriteRule ^oai/?$ /oai/%2/records/all/1.xml? [L]
```
(the identifiers and `set=` variants follow the same pattern; `%2` and `%5` refer to the groups of the last matching condition, so
the order of conditions matters.)

### Validation

xmllint 2.x with the schemas fetched to scratch (OAI-PMH.xsd, oai_dc.xsd, simpledc20021212.xsd, xml.xsd, oai-identifier.xsd,
combined by a small wrapper schema): every 6th file of that build plus identify, sets, formats, the first and last
oai_dc pages and a GetRecord validate (710 oai_dc/envelope files, 0 errors); a deliberate bad datestamp is rejected.
All 4,239 files (in the OAI_RECORDS build only one oai_dc and one oai_ead3 get file were checked)
are well-formed. The EAD3 inside oai_ead3 was **not** validated against the EAD3 schema (the OAI envelope allows any content).
Worker tests: `npm test` inside apps/oai-worker (fake files) or `OAI_DIR=<built oai folder> node --test test/*.test.mjs`
in apps/oai-worker; both pass (error codes, resumption, date logic). Not part of the root `npm test`.

### Not verified

- No real harvester (e.g. `oai-harvest`, Sickle, CORE, Europeana) was run; the Worker was not deployed and `wrangler dev` not run
  (a fake `fetch` stands in); nginx and Apache snippets are untested; the EAD3 schema URL
  `https://www.loc.gov/ead/ead3.xsd` in ListMetadataFormats was not fetched.
- GitHub Pages file-count and size limits for 38k files (site limit 1 GB) not tested.
- Per-collection `ListRecords` of a collection with many pages was checked by file name and tokens only for the sampled files.

## 2026-12-10 night: Worker under `wrangler dev` against the full NAJ build

Setup: full NAJ sample (18,765 records, 1 collection) built with HOSTING=static into a local scratch folder and served on
127.0.0.1:4336; `wrangler dev --port 8799 --var STATIC_BASE:http://127.0.0.1:4336/archives-lite/oai --var RECORDS:0`
(wrangler 4.171.0). A Python harvester (urllib + ElementTree) followed resumption tokens to the end.

- ListRecords oai_dc: 18,765 identifiers, all unique, 188 pages, 0.8 s locally. ListIdentifiers: same 18,765, 38 pages.
  ListRecords with set c2999753: the same 18,765. oai_ead3: 1 record (the collection). The last page carries an empty
  `<resumptionToken/>` as the protocol requires; `completeListSize` is not given (optional).
- Errors: badVerb (unknown verb, no verb), badArgument (missing prefix, token plus prefix, bad date, from > until,
  extra argument on Identify), cannotDisseminateFormat, badResumptionToken, idDoesNotExist, noRecordsMatch (unknown
  set, from in the future, until in the past). from = until = the datestamp gives the whole list.
  GetRecord without record files: HTTP 501, plain text (as designed).
- Every response tried is well-formed XML (xmllint); Content-Type text/xml; charset=utf-8; Cache-Control max-age=3600.
- `OAI_DIR=<out2>/oai node --test` in apps/oai-worker: 2/2 pass.
- Not done: validation against OAI-PMH.xsd (no local copy); a third-party harvester; a deployed Worker.
  The Identify baseURL is the build's OAI_BASE_URL (example host here), not the Worker URL: a real deployment must
  build with OAI_BASE_URL set to the Worker.
- Schema check (same night): OAI-PMH.xsd, oai-identifier.xsd, oai_dc.xsd, simpledc20021212.xsd, xml.xsd (downloaded
  from openarchives.org / dublincore.org / w3.org into a local scratch folder, imports pointed at the local copies) plus ead3.xsd,
  joined by a driver schema, `xmllint --schema`. All 459 XML files of the full NAJ build validate, and so do 12 Worker
  responses (Identify, ListSets, ListMetadataFormats, first/middle/last pages, ListIdentifiers, oai_ead3, and the
  error responses badVerb, noRecordsMatch, idDoesNotExist). The wildcards in OAI-PMH.xsd are strict, so the
  metadata inside each record (oai_dc, EAD3) was checked too.

2026-12-10: edited for the public release (test-data names and local paths removed).

## 2026-12-13: the nginx rule, tested on a running server

Tested on nginx 1.27 (Docker, `nginx:1.27-alpine`), first locally and then on the server of a private sample site
(33,721 pages, built with `HOSTING=static OAI_RECORDS=1 OAI_BASE_URL=https://<site>/oai`). The rule above was extended:
`metadataPrefix` is checked (`oai_dc|oai_ead3`, so `../../etc` gets 400), `set=c<id>` chooses the set, and GetRecord maps
`identifier=oai:<host>:<id>` (with `:` or `%3A`; nginx does not decode `$arg_`) to `/oai/<prefix>/get/<id>.xml`.

```
location = /oai {
    default_type text/xml;
    set $oai "";
    set $p "";
    set $scope all;
    if ($arg_metadataPrefix ~ "^(oai_dc|oai_ead3)$") { set $p $arg_metadataPrefix; }
    if ($arg_set ~ "^c[0-9]+$") { set $scope $arg_set; }
    if ($arg_verb = Identify) { set $oai /oai/identify.xml; }
    if ($arg_verb = ListSets) { set $oai /oai/sets.xml; }
    if ($arg_verb = ListMetadataFormats) { set $oai /oai/formats.xml; }
    set $vp "$arg_verb:$p";
    if ($vp ~ "^ListRecords:(?<lr>oai_[a-z0-9]+)$") { set $oai /oai/$lr/records/$scope/1.xml; }
    if ($vp ~ "^ListIdentifiers:(?<li>oai_[a-z0-9]+)$") { set $oai /oai/$li/identifiers/$scope/1.xml; }
    if ($arg_resumptionToken ~ "^(?<tp>oai_[a-z0-9]+)\.(?<tv>records|identifiers)\.(?<ts>all|c[0-9]+)\.(?<tn>[0-9]+)$") {
        set $oai /oai/$tp/$tv/$ts/$tn.xml;
    }
    set $gr "$arg_verb:$p:$arg_identifier";
    if ($gr ~ "^GetRecord:(?<gp>oai_[a-z0-9]+):oai(%3A|:)[A-Za-z0-9.-]+(%3A|:)(?<gid>[0-9]+)$") {
        set $oai /oai/$gp/get/$gid.xml;
    }
    if ($oai = "") { return 400; }
    rewrite ^ $oai break;
}
```

Checked: Identify (baseURL and adminEmail as set), ListMetadataFormats, ListSets, ListRecords page 1 and a resumptionToken
page, ListIdentifiers with `set=c1`, GetRecord with `:` and with `%3A` (all 200, `text/xml`); unknown id 404; bad prefix and
unknown verb 400. Limits: a missing record gives HTTP 404, not the OAI `idDoesNotExist` error document; no argument
validation beyond the prefix; `from`/`until` are ignored (full lists, as above). Not checked with a harvester or validator.
Pitfall: a single-file bind mount of nginx.conf keeps the old file after the host file is replaced (new inode), so
`nginx -s reload` keeps the old rules; restart the container instead. The Apache snippet is still untested.
