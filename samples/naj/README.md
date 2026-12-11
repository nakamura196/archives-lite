# NAJ sample: 公文録 (Meiji 1-3) and three further fonds

Sample records for archives-lite, taken from the catalogue of the National Archives of Japan (NAJ) Digital Archive.

- Source: https://www.digital.archives.go.jp/ (SPARQL endpoint `https://www.digital.archives.go.jp/sparql`)
- Fonds: 第一類 公文録 (fonds/2999753) and its sub-fonds 公文録・明治元年 (568363), 明治2年 (568355), 明治3年 (568358).
  Added later on 2026-12-10, so the demo lists several collections: 第一類 公文別録 (fonds/2999816), 第四類 上書建白書 (fonds/2999881)
  and 第二類 巡幸録 (fonds/1068803), all in the same group 太政官・内閣関係 (fonds/567818) and each fonds -> file -> item.
  公文別録 has a thumbnail but no IIIF manifest for nearly all records (10 of 6,398 have one).
- Terms: https://www.digital.archives.go.jp/secondary-use (catalogue data is CC0; digital content may be used freely, with credit).
- Credit: 国立公文書館所蔵 + title, reference code, URI. Every row carries the credit and its NAJ URI in `notes`.
- Retrieved: 2026-12-10.

## What was rearranged

The catalogue data was rearranged by us; it is not NAJ's own publication format and NAJ did not make this file.

- NAJ levels mapped to `level`: 資料群 (top) = fonds, year sub-fonds = series, 簿冊 = file, 件名 = item.
- `id` = NAJ numeric id, `parent_id` = NAJ `dct:isPartOf`, `identifier` = NAJ reference code (e.g. 公00243100-02400).
- `date`, `date_begin`, `date_end` come from `prov:startedAtTime` / `endedAtTime`; `date` is `begin/end` when they differ.
- `creator` = `foaf:name`; `access_conditions` = `ead:accessrestrict` without its numeric prefix.
- `iiif_manifest` = NAJ IIIF manifest URL (`https://www.digital.archives.go.jp/api/iiif/<id>/manifest.json`); `image` = NAJ thumbnail URL.
- NAJ has no abstract or subject headings for these records, so `scope_content`, `subjects` and `extent` are empty.
- Rows are ordered by reference code (not by title, which embeds kanji numerals), parents before children.
- Images are referenced by URL only; none are downloaded into this repository.

## Files

| File | Rows | Content |
|---|---|---|
| `records.csv` | 28,074 | 4 fonds, 3 series, 836 files, 27,231 items |
| `quickstart/records.csv` | 415 | fonds, 明治2年 series, its 33 smallest files (by item count), their 380 items |
| `examples/info-json.csv` | 3 | three items that use `iiif_info` (IIIF Image API info.json) instead of `iiif_manifest` |
| `site.yml` | | site settings |

One item (2345714, 公00220100-09200) has no manifest in NAJ.

For the `iiif_info` examples, the info.json URL is the service id from the item's manifest (`/api/content/item/...`). The `/api/content/pub/...` form of the same URL also returned 200 when checked.

## Regenerate

```
node scripts/naj/build-naj-sample.mjs
```

Needs `curl` and Node; no dependencies. Requests are sequential with a 1 s pause and the User-Agent `archives-lite sample builder`. Raw responses are cached in `samples/naj/cache/` (git-ignored), so reruns are offline; delete that folder to fetch again (about 120 requests, 3 minutes). The `examples/info-json.csv` file is only rewritten when the environment variable `NAJ_INFO_JSON` is set (a JSON array of `{id, url}`); otherwise it is left as it is.
