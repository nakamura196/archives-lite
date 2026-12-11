---
title: Importing from ArchivesSpace
description: Moving descriptions from an ArchivesSpace server into the static site.
---

## What exists today

A read-only exporter (`scripts/export-aspace.py`) reads resources and archival objects through the ArchivesSpace backend API. `scripts/import-aspace.mjs` loads that export into the editor app's database. A test with 39,823 records loaded in 4.4 seconds. Counts were checked against the source.

:::caution[Planned — not implemented yet]
Writing the same records CSV from ArchivesSpace is not implemented. The decided design is that the exporter writes the records CSV, so there is one build path: CSV to site.
:::

Repository-level publish flags need care: in one test every record was published but the repository was not, and importing as is made all records public.
