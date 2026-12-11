## 2026-12-10 — NAJ sample fonds candidates

Goal: pick a National Archives of Japan (NAJ) Digital Archive (https://www.digital.archives.go.jp/) fonds of roughly 10,000–50,000 records, no people photographs, plus a 100–500 record quick-start subset. Nothing was imported; no project files other than this note were touched.

### Method and URLs opened

- Help, section 6 (metadata, SPARQL, IIIF): https://www.digital.archives.go.jp/howto/helpKbun_06. Section 6.6 only lists compatible viewers (Mirador, Universal Viewer, IIIF Curation Viewer). It does not describe the manifest URL pattern; that was found in the RDF (`rdfs:seeAlso`).
- Counts: SPARQL endpoint `https://www.digital.archives.go.jp/sparql` with `COUNT`, `GROUP BY` and `dct:isPartOf` / `isPartOf+`. Only URIs starting `http://www.digital.archives.go.jp/` were counted. The endpoint also holds duplicate `da-pro.test-fy25da.net` URIs, which must be filtered out. Nothing was crawled. About 40 requests in total.
- Record samples: `https://www.digital.archives.go.jp/fonds/568355.ttl`, `/file/2345220.ttl`, `/file/2345220.json`, `/item/2345491.ttl`.
- Manifests: `https://www.digital.archives.go.jp/api/iiif/2345220/manifest.json` (file) and `.../api/iiif/2345491/manifest.json` (item).
- Image API: `.../api/content/item/da12/C101731281800/iiif/M0000000000000069740_0067.jp2/info.json` and `.../full/400,/0/default.jpg`.
- Notes: Python `urllib` got HTTP 400 from the SPARQL endpoint while `curl` worked (cause not investigated; use curl). Scratch files are kept in a local folder, not in the repository.

### Hierarchy

NAJ has four levels: fonds (資料群, possibly nested), file (簿冊), item (件名・細目). For 公文録 the chain is:

行政文書 > ＊内閣・総理府 > 太政官・内閣関係 > 第一類 公文録 (fonds/2999753) > 公文録・明治N年 (sub-fonds) > 簿冊 (file) > 件名 (item).

So the tree is about 6 deep from the top, and 3 below the year fonds.

### Candidates (measured by SPARQL)

**A. 公文録 (Kobun Roku, Meiji cabinet-level official documents), https://www.digital.archives.go.jp/fonds/2999753**
- Whole series: 17 year sub-fonds (明治元年–明治18年), 4,101 files, 110,236 items. Too large for the 10k–50k target as a whole, but it splits cleanly by year.
- Per-year (files / items): 明治元 66/3,959; 2年 250/11,116; 3年 135/3,235; 4年 174/5,101; 5年 108/3,257; 6年 286/7,152; 7年 358/8,067; 8年 344/8,000; 9年 283/6,162; 10年 230/5,114; 11年 186/5,250; 12年 203/4,503; 13年 283/5,903; 14年 302/7,093; 15年 240/6,729; 16年 216/6,360; 17年 231/6,773; 18年 206/6,462.
- Sensible 10k–50k group: 明治元〜3年 (3 year fonds, 451 files, 18,310 items), or 明治2年 alone (250 files, 11,116 items).
- Dates: 1867–1885 range overall. 明治2年 files carry years 1869–1871.
- Content: petitions and reports from domains and ministries to the Council of State (太政官). Text documents, no portraits.

**B. 太政類典 (Dajo Ruiten), https://www.digital.archives.go.jp/fonds/2321535**
- Whole: 8 sub-fonds, 1,149 files, 62,036 items (slightly above the target as a whole).
- Sub-fonds (files / items): 第1編 慶応3〜明治4 (568541) 222/15,342; 第2編 明治4〜10 (568540) 382/17,608; 第3編 明治11〜12 (568539) 101/4,591; 第4編 明治13 (568543) 70/2,741; 第5編 明治14 (568548) 50/2,458; 外編 (568542) 50/3,268; 草稿 (568544) 238/14,609; 雑部 (568545) 36/1,419.
- 第1編 or 第2編 each fit the 10k–50k range; 第1編+第2編 gives about 33k items.
- Same document type as A (compiled legal and administrative records), same IIIF scheme (checked on the 第1編 count below).

**C. Smaller ones (below the target, listed for completeness)**
- 公文別録 (fonds/2999816): 270 files, 6,127 items.
- 採余公文 (fonds/3000136): 55 files, 5,557 items.
- 公文雑纂 (fonds/2321512): 67 sub-fonds, 6,218 files, 82,264 items (too large; many topics, so more risk of people-related material was not checked).

### Digital images and IIIF (verified on 公文録 明治2年, 568355, and 太政類典 第1編, 568541)

- Almost all items have images: 明治2年: 11,115 of 11,116 items have a manifest link (`rdfs:seeAlso`), and all 11,116 are `dct:subject "image"`. 第1編: 15,338 of 15,342.
- Manifest URL pattern: `https://www.digital.archives.go.jp/api/iiif/<id>/manifest.json`, for files and items alike. Fetched two: both return valid JSON, IIIF Presentation API 2.x (`sc:Manifest`). The file manifest 2345220 has 6 canvases; the item manifest 2345491 has 1 canvas. Note: that file has 54 item records but 6 canvases in its manifest. Why is unverified (the manifest may cover only part of the file).
- Metadata inside the manifest: attribution "National Archives of JAPAN", license `https://www.digital.archives.go.jp/secondary-use`, label, reference code, creator, date.
- NAJ images ARE served through the IIIF Image API: v2, level 1, profile in the manifest `service`. Example `info.json` (HTTP 200, `application/ld+json`, `access-control-allow-origin: *`) gives width 6304, height 4696, tiles 256 with scale factors 1–32, `maxWidth`/`maxHeight` 3000. A `full/400,/0/default.jpg` request returned a 400x298 JPEG (also with `access-control-allow-origin: *`). So building a manifest from an external info.json is feasible: use the service `@id` as the base, and read width and height from info.json.
- Caveat: the `@id` inside `info.json` uses the path `/api/content/pub/da12/...`, while the manifest service id uses `/api/content/item/da12/...`. Both paths seem to work as a base, but only the `item` path was requested; the `pub` path was not fetched (unverified).
- Image size: the full images are large (6304x4696 px in the sample), so keep to the IIIF sizes (`/full/400,/0/default.jpg`) and do not copy images.
- The manifest endpoint also sets cookies (session, load balancer). The manifest is fine for browser use because CORS is open.

### Mapping one real record (item 2345491, from `/item/2345491.ttl`, and its manifest)

| CSV column | Value from NAJ |
|---|---|
| id | `2345491` (NAJ numeric ID) |
| parent_id | `2345220` (`dct:isPartOf` file) |
| level | item (`ead:materialspec` "3:件名"; file "2:簿冊"; fonds "1:資料群") |
| identifier | `公00243100-02400` (`dct:identifier`, the reference code) |
| title | 中野県庁焼亡ニ付日誌御布告類御下渡願 (`dct:title`) |
| date | `1870` (`prov:startedAtTime`; the manifest has `18700000`) |
| date_begin / date_end | 1870 / (none on the item; files have both `startedAtTime` and `endedAtTime`) |
| extent | not provided (the file manifest canvas count could stand in for pages) |
| scope_content | not provided: no `dct:abstract` on any 公文録 or 太政類典 record queried (0 of 11,116 and 0 of 15,342) |
| access_conditions | `01:公開` (`ead:accessrestrict`), plus `ead:userestrict "internet"` |
| notes | the hierarchy path string, physical location 本館 (`ead:physloc`, files only), medium 紙, language 日本語 (files only) |
| agent role column | `foaf:name` "太政官" (the creator; roles are mostly given as "選者:" / "その他:" prefixes only for books such as 史記) |
| subjects | none (no subject headings; `dct:subject` only holds the content type "image") |
| image / iiif_manifest | `https://www.digital.archives.go.jp/api/iiif/2345491/manifest.json`; thumbnail `https://www.digital.archives.go.jp/thumb/2345491/C101731281800.jpg` |
| published | set by us |

Also: `dct:license` is `others` on every record counted (the rights text is on the secondary-use page; catalogue data is CC0, digital content needs credit "国立公文書館所蔵" + title, reference code, URI, per the brief). The record URI, `https://www.digital.archives.go.jp/item/2345491`, serves as the credit URI.

### Risks

- People photographs: none expected. These are paper administrative documents (petitions, reports, regulations). Not every page was viewed (unverified); a spot check of images is still advisable.
- Privacy: Meiji-era (1867–1885) records name officials and domain lords and are published under 公開 status; low risk. Per-record `accessrestrict` was uniformly `01:公開` for the two sub-fonds counted.
- Missing fields: no abstract and no subjects, so the scope_content and subjects columns will be empty for A and B. The title carries the information.
- Image size is large (about 6300x4700 px). Use IIIF sizes only.
- The data has the `da-pro.test-fy25da.net` duplicates: filter on the `www.digital.archives.go.jp` prefix.
- The 公文録 file titles embed volume numbers in kanji (e.g. 第百七十二巻); sorting by title will not be numeric. The reference code (`公00243100`) is better for ordering.

### Quick-start subset (100–500 records)

Taking the smallest files of 公文録 明治2年 (568355): the 33 smallest files hold 380 items (413 records including the files). The 15 smallest files hold 81 items. Alternative: pick one year-fonds sub-set by file, e.g. several 藩伺 (domain petition) files, which are thematically coherent. The full file list with counts is a local scratch file.

### Recommendation

Use 公文録 明治元〜3年 (fonds 568363, 568355, 568358), 451 files, 18,310 items, about 18.8k records, as the large sample: one coherent series, all text documents, 99.99% of items have IIIF manifests, three nesting levels under the year fonds. Quick-start: the 33 smallest 明治2年 files (413 records). If 18k is too much for a first full run, 明治2年 alone (11,116 items, 250 files) is the lower bound.
Alternative for a second sample or a stress test: 太政類典 第1編 (15,342 items, 222 files), or the whole 公文録 (110,236 items).

## 2026-12-10 — NAJ sample built (samples/naj/)

Built with `node scripts/naj/build-naj-sample.mjs` (curl to the SPARQL endpoint, one predicate per query, 2,000 rows per page, sequential, 1 s pause, cached under `samples/naj/cache/`, about 120 requests). Nothing committed or deployed.

- `records.csv`: 18,765 rows (1 fonds, 3 series, 451 files, 18,310 items), 7.1 MB. File and item counts match the survey exactly.
- `quickstart/records.csv`: 415 rows (1 fonds, 1 series, 33 files, 380 items), 160 KB.
- `examples/info-json.csv`: 3 items with `iiif_info` instead of `iiif_manifest`. For all three, the `/api/content/item/...` and `/api/content/pub/...` info.json URLs both returned 200 (so the path difference in the survey does not matter here); the CSV uses the `item` form from the manifest.
- Checks: no duplicate id, no orphan parent_id, parent before child in every row; 19 of 20 random manifest URLs checked with `curl -sI`, all 200 (the 20th was lost to a shell `read` quirk, not checked). 18,309 of 18,310 items have a manifest; item 2345714 (公00220100-09200) has none in NAJ.
- Dates are partly month-precision (e.g. 1869-04), not only years as the survey assumed; `date` is `begin/end` when they differ.
- `image` holds the NAJ thumbnail URL (`foaf:thumbnail`), present on every file and item checked in the quick-start set (413 of 415 rows; fonds and series have none).
- Not verified: the full item set was not scanned for photographs of people; the other 18,000 manifests were not requested.

2026-12-10: edited for the public release (test-data names and local paths removed).

## 2026-12-10 (later) — demo grown to four collections

The public demo listed one collection (公文録), so its collection page looked nearly empty. Added three fonds from the
same group 太政官・内閣関係 (fonds/567818): 第一類 公文別録 (2999816), 第四類 上書建白書 (2999881), 第二類 巡幸録 (1068803).
Each is fonds -> file -> item (no year sub-fonds). `records.csv` is now 28,074 rows (4 fonds, 3 series, 836 files,
27,231 items). Chosen by size: the Pages site should stay under 1 GB and the 18.8k demo was 433 MB (about 23 KB per
record), so about 30k records fits; 第六類 太政類典 (about 63k descendants) was too large.
公文別録 has a thumbnail but no IIIF manifest for 6,388 of 6,398 records, so the build fetches their image sizes
(cached in `samples/naj/image-sizes.json`).

## 2026-12-11 — image sizes fetched apart from the build; /digital/ paged

- The build sizes every image given by URL, also the thumbnail of a record that has a manifest: 28,050
  NAJ thumbnail URLs, not only the 6,384 of 公文別録. Range GETs (bytes=0-65535) to NAJ thumbnails answer 206 with
  Content-Length 65536 for a file of about 10 KB and then wait about 16 s for the missing bytes (curl over HTTP/2);
  a whole-file GET takes about 0.3 s. New `scripts/fetch-image-sizes.mjs` fetches whole files, 4 at a time,
  saving every 200, and is run apart from the build; `IMAGE_SIZES=cache-only` (set in pages.yml) makes the build
  use only `image-sizes.json`. 28,050 URLs took about 35 min; about 2,500 got HTTP 403 in the first minutes
  (after an 8-at-a-time build had just hit the server) and succeeded on a retry 2 at a time; 3 are 404 at NAJ.
- `build-site.mjs` copied the seed cache only when the build folder had none, so an older cache there hid the
  newer one; it now merges them.
- Largest downloads of the 28k demo (gzip): all 30 search shards 1.0 MB, palette.json 0.6 MB, the 1870s year
  files 0.65 MB; a record page with its tree path about 15 KB. The outlier was /digital/2999753/: one page with
  18,760 thumbnails, 14.9 MB of HTML (1.27 MB gzip). It is now paged, 500 files per page (`DIGITAL_PAGE_SIZE`).
  Not checked on a real phone.
