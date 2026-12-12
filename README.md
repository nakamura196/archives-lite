# archives-lite

A lightweight archival description system that covers the core of ArchivesSpace
and runs entirely on Cloudflare's free plan (Workers, D1, R2, Access).

Status: early prototype, usable. The admin app works locally. The public site is a static site that can be built from the admin data or directly from a CSV file (see the CSV template in the documentation).

- Documentation: https://nakamura196.github.io/archives-lite/
- Demo (28,074 records in 4 collections from the National Archives of Japan sample): https://nakamura196.github.io/archives-lite-demo/ (its own repository: https://github.com/nakamura196/archives-lite-demo)

License: MIT (see `LICENSE`). Third-party notices: `THIRD_PARTY_NOTICES.md`.

## What it does

- Hierarchical description (fonds → sub-fonds → series → sub-series → file → item) with ISAD(G) fields
- Agents (persons, corporate bodies, families) and subjects, linked to records with roles
- Digital objects: files stored in R2, or external URLs (e.g. IIIF manifests)
- Japanese-aware full-text search (SQLite FTS5 trigram: substring matches, order-sensitive)
- EAD3 export, generated in the browser
- Import from EAD 2002, EAD3, EAC-CPF and MARCXML (bibliographic and authority) into the CSV folder (`npm run import:xml -- file.xml --out DIR`)
- Import from JSON trees (`fixtures/sample.json` format, or archivebase `kurax-archival-hierarchy` exports)

Deliberately left out: accessions, shelf management on screen (shelves are a table, `locations.csv`; `npm run report:locations -- DIR` writes a staff report of used and free space), assessments, rights records, background jobs, fine-grained permissions.

## Layout

```
packages/core   data model, labels (en/ja), date normalisation, EAD3 export (shared)
apps/admin      Vite + React SPA (Workers Assets) + Hono API Worker, D1, R2
apps/public     Astro static site (published records only), deployed as static assets
scripts/        import-tree.mjs (JSON → D1), export-public.mjs (D1/R2 → apps/public), reset-local.sh
fixtures/       fictional sample data
docs/notes/     lab notes (design decisions, measurements)
```

The admin app and the public site are deployed separately:
the admin app sits behind Cloudflare Access; the public site is static and contains only published records.

## Local development

```sh
npm ci
npm run reset:local          # create local D1 and load fixtures/sample.json
cp apps/admin/.dev.vars.example apps/admin/.dev.vars
npm run dev:admin            # http://localhost:5173
```

`ALLOW_UNAUTHENTICATED=true` in `.dev.vars` skips the Access check, and only for `localhost`.

Public site:

```sh
npm run export:local         # published records + published files → apps/public/data, apps/public/public/files
npm run build -w apps/public
npm run preview -w apps/public   # serves dist/ exactly as Workers Assets would
```

A record appears on the public site only if it and all its ancestors are published.
Files are copied into the static build, so the public site needs no Worker and no public R2 bucket;
the export removes copies of files that are no longer published.
A build takes only the files its own `export.json` names, so several sites can be built from one checkout without mixing their images.
Search runs in the browser over the files in `/search-index/`; the query is kept in the fragment (`/search/#q=...`).
It takes `OR`, `-word`, `"a phrase"` and fields (`題名:写真`), typed or filled in as rows.
Each collection is also published as EAD3 at `/ead/<id>.xml`, as EAD 2002 at `/ead2002/<id>.xml` and as one MARCXML record at `/marc/<id>.xml`;
a collection with files also has MODS at `/mods/<id>.xml` and METS at `/mets/<id>.xml`.
Agents are published as EAC-CPF at `/eac/<agent id>.xml` (or combined in `/eac/agents.xml` when there are too many for the file limit)
and as MARC authority records at `/marc-auth/agents.xml`.

## Deployment (not done yet)

1. `wrangler d1 create archives-lite` and put the id in `apps/admin/wrangler.jsonc`; `wrangler r2 bucket create archives-lite-files`
2. `npm run db:migrate:remote -w apps/admin`
3. Create a Cloudflare Access application for the admin hostname; set `ACCESS_TEAM_DOMAIN` and `ACCESS_AUD`
4. `npm run deploy -w apps/admin`
5. Public site: `npm run export:remote -w apps/public && npm run deploy -w apps/public` (reads D1 only; no rows written)

Without `ACCESS_AUD` the API answers 503 to every request.

## Free-plan limits that shape the design

- D1 writes: 100,000 rows/day for the whole account (shared with other projects). `import-tree.mjs` prints an estimate and refuses remote imports above 50,000 rows without `--force`.
- Static files: 20,000 per deployment and 25 MiB each (Workers Assets). The public site build keeps under the first and warns about files over the second (`HOSTING=static` turns both off).
- Worker CPU: 10 ms per request. Heavy work (EAD3, bulk import) runs in the browser or locally.
- Uploads: up to 95 MB per file through the Worker; R2 free storage is 10 GB, so keep originals in the AIP and upload access copies only.
