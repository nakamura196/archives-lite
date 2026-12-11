---
title: Editor app
description: The separate, optional editor app for people who prefer forms to spreadsheets.
---

The editor app is optional. You can maintain the CSV in a spreadsheet and never use it.

## What exists today

A single-page app with an API on **Cloudflare Workers**, data in **D1**, files in **R2**, behind **Cloudflare Access**. It edits hierarchical records with ISAD(G) fields, agents and subjects, and stores uploaded files. It exports EAD3 in the browser. See the repository README for local setup.

:::caution[Planned — not implemented yet]
Exporting and importing the records CSV is not implemented. The decided design: the CSV columns always cover every field the editor can edit, files go in a folder beside the CSV, and the id is the call number when present (duplicates are checked at export), otherwise the internal number.
:::

The free plan limits D1 writes to 100,000 rows per day for the whole account, so bulk loads are estimated first and refused above 50,000 rows without `--force`.
