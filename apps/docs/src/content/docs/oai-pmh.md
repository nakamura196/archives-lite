---
title: Harvesting (OAI-PMH)
description: How aggregators and other harvesters can read the site with OAI-PMH, what works on plain static hosting, and the optional Worker.
---

OAI-PMH is the protocol that aggregators and other tools use to collect (harvest) descriptions from a repository. %%PRODUCT%% writes everything a harvester could ask for as files when the site is built. No database or server program is involved.

## The limit of static hosting

A harvester asks for an address such as `/oai?verb=ListRecords&metadataPrefix=oai_dc`. A static host serves files by their path and ignores the part after `?`. So a static host alone **cannot answer a harvester**: `?verb=Identify` and `?verb=ListRecords` would return the same thing.

Something must turn the request into the right file. There are two ways.

| Way | What it needs | Base URL for the harvester |
|---|---|---|
| A small Worker in front of the site (`apps/oai-worker`, Cloudflare Workers) | A free Cloudflare account. Works in front of GitHub Pages. | The Worker's address |
| A rewrite rule on a server you control (Apache or nginx) | A rental server where you can edit the settings | `https://<your site>/oai` |

With neither, the site is not harvestable by the protocol. The files are still there, and a script can read them (`/oai/oai_dc/records/all/1.xml`, then the next page named in each file).

## What is written

The build writes the files under `/oai/`. It is on by default.

- Metadata formats: `oai_dc` (Dublin Core) and `oai_ead3` (EAD3). The EAD3 prefix is `oai_ead3`, not `oai_ead`, because ArchivesSpace's `oai_ead` is EAD 2002, and a harvester that expects 2002 would fail without a message.
- Sets: one set for each collection (`c<collection id>`), and the whole repository.
- Identifier: `oai:<host name>:<record id>`.
- The date stamp of every record is the date of the build, and `from` and `until` work at the granularity of a day. After each rebuild, an incremental harvest fetches everything again.
- Deleted records are not reported.
- `oai_dc` pages hold 100 records, and `oai_ead3` pages hold one collection each.
- Not mapped to Dublin Core: the ISAD(G) elements that Dublin Core has no place for.

What the Worker answers: `Identify`, `ListMetadataFormats`, `ListSets`, `ListRecords` and `ListIdentifiers` (with `set`, `from`, `until` and resumption tokens). `GetRecord` works only if you build with `OAI_RECORDS=1`; otherwise the Worker answers it with HTTP 501 and a short reason. A harvester that uses `ListRecords` is not affected.

## Environment variables for the build

| Variable | Default | Meaning |
|---|---|---|
| `OAI` | `on` | `off` writes no OAI files. |
| `OAI_BASE_URL` | `<site address>/oai` | The base URL that `Identify` reports. With the Worker, set it to the Worker's address. |
| `OAI_ADMIN_EMAIL` | `webmaster@<host name>` | The contact address that `Identify` must contain. Set a real one; the build warns if it is missing. |
| `OAI_REPOSITORY_ID` | the host name | The repository part of identifiers. |
| `OAI_EAD_PREFIX` | `oai_ead3` | The name of the EAD3 format. `oai_ead` publishes EAD3 under ArchivesSpace's name, which is usually not what you want. |
| `OAI_RECORDS` | off | `1` also writes one file per record, for `GetRecord`. It adds a file per record. |
| `OAI_PAGE_SIZE` | `100` | Records per page of `oai_dc`. |
| `OAI_ID_PAGE_SIZE` | `500` | Identifiers per page. |
| `OAI_EAD_PAGE_SIZE` | `1` | Collections per page of `oai_ead3`. |

## Setting up the Worker

1. Build the site with `OAI_BASE_URL` set to the Worker's address and `OAI_ADMIN_EMAIL` set to your contact address. Publish it as usual.
2. In `apps/oai-worker/wrangler.jsonc`, set `STATIC_BASE` to the place of the `oai` folder, for example `https://<owner>.github.io/<repo>/oai`. Set `RECORDS` to `1` only if you built with `OAI_RECORDS=1`.
3. Run `wrangler deploy` in `apps/oai-worker`. It needs no KV, database or paid plan.
4. Give the Worker's address to the harvester as the base URL.

## On a Cloudflare-hosted site

A site published on Cloudflare has a limit of 20,000 files (see [Site configuration](../configuration/)). The OAI files count. The standard set is small for a small site, but `OAI_RECORDS=1` adds one file for each record. If the site is near the limit, set `OAI=off` or use plain static hosting.

## Not yet checked

No real harvester has been run against the site. The Worker has been tested with fake files but not deployed. The Apache and nginx rewrite rules are not written into these docs because they have not been tried on a running server. The notes in `docs/notes/oai-pmh.md` of the repository contain draft rules.
