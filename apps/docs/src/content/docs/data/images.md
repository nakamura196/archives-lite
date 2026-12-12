---
title: Images
description: The four ways to attach images to records, and what the site makes from each.
---

Images are attached to a record in the `image`, `iiif_info` and `iiif_manifest` columns of `records.csv`. For several files per record, or files with titles, use `files.csv` (see [CSV columns](../columns/)).

| Case | What you write | What happens |
|---|---|---|
| **1. A local file** | `image`: a path inside the `images/` folder beside the CSV, for example `images/a/001.jpg` | The file is copied into the site. Its size is read from the file. A IIIF manifest is generated for the record. |
| **2. An outside image** | `image`: an `http(s)` URL of a JPEG or PNG | The site links to it. The size is read from the first 64 KB of the file. A manifest is generated. |
| **3. An outside IIIF image service** | `iiif_info`: the URL of an `info.json` | The size comes from the `info.json`. The full image is requested from the service (`full/full/0/default.jpg` for Image API 2, `full/max/0/default.jpg` for 3). A manifest is generated that names the service, so viewers can zoom by loading only the part on screen. |
| **4. An existing manifest** | `iiif_manifest`: a manifest URL | The record links to the outside manifest, and the viewer opens it. No manifest is generated. |

Rules the check enforces: a local path must stay inside `images/` (no absolute path, no `..`); the file must exist; IIIF URLs must be `http` or `https`.

Sizes of outside images and `info.json` files are fetched while building and remembered, so a rebuild does not ask again. If the outside server is down the build says so.

:::note
Keep the originals in your preservation storage and publish access copies only. A static host limits the total size (see [Deploying](../../deploy/github-pages/)); the GitHub Pages limit is 1 GB.
:::

## The viewer

A record with a IIIF manifest has a button, 「拡大して見る」 (view enlarged). It opens a viewer inside the page with zoom, full screen and, for several images, previous and next. It reads IIIF Presentation API 2 and 3.

- Nothing of the viewer is loaded until the button is pressed, apart from a script of under 1 KB. The viewer ([OpenSeadragon](https://openseadragon.github.io/), about 87 KB compressed) is part of the site; no CDN is used.
- An outside manifest opens only if its server allows other sites to read it (CORS). If it does not, the viewer says so; the links to the manifest and to Mirador stay beside it.
- An image without an image service (cases 1 and 2) is loaded whole, so a very large file takes time to open.
- Without JavaScript the button is not shown; the images and links remain.
