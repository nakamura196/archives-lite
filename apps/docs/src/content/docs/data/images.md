---
title: Images
description: The four ways to attach images to records, and what the site makes from each.
---

Images are attached to a record in the `image`, `iiif_info` and `iiif_manifest` columns of `records.csv`. For several files per record, or files with titles, use `files.csv` (see [CSV columns](../columns/)).

| Case | What you write | What happens |
|---|---|---|
| **1. A local file** | `image`: a path inside the `images/` folder beside the CSV, for example `images/a/001.jpg` | The file is copied into the site. Its size is read from the file. A IIIF manifest is generated for the record. |
| **2. An outside image** | `image`: an `http(s)` URL of a JPEG or PNG | The site links to it. The size is read from the first 64 KB of the file. A manifest is generated. |
| **3. An outside IIIF image service** | `iiif_info`: the URL of an `info.json` | The size comes from the `info.json`. The full image is requested from the service (`full/full/0/default.jpg` for Image API 2, `full/max/0/default.jpg` for 3). A manifest is generated whose image is that full image; the service itself is not yet used for zooming. |
| **4. An existing manifest** | `iiif_manifest`: a manifest URL | The URL is shown on the record as a link to the outside manifest. No manifest is generated, and the viewer does not show it yet. |

Rules the check enforces: a local path must stay inside `images/` (no absolute path, no `..`); the file must exist; IIIF URLs must be `http` or `https`.

Sizes of outside images and `info.json` files are fetched while building and remembered, so a rebuild does not ask again. If the outside server is down the build says so.

:::note
Keep the originals in your preservation storage and publish access copies only. A static host limits the total size (see [Deploying](../../deploy/github-pages/)); the GitHub Pages limit is 1 GB.
:::
