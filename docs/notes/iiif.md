# IIIF in the public site

## 2026-12-10: Image API services and external manifests (apps/public)

- `iiif.ts` adds `service` to the painting body when the export file has `iiif_service` (CSV column `iiif_info`).
  v2: `{"@id", "@type": "ImageService2", "profile": "level1"}`; v3: `{"id", "type": "ImageService3", "profile": "level1"}`.
  Canvas and body sizes come from the export (the converter reads info.json); nothing is fetched at build time.
- Thumbnails are `<service>/full/<w>,/0/default.jpg`: `w,` is sizeByW, level 1 in both API versions, so it is safe
  under the declared profile. Used for the manifest thumbnail, the record page (600 px) and the digital-materials grid (400 px).
  Checked once against the NAJ (v2) and iiif.io (v3) servers: both return image/jpeg.
- A file with `iiif_manifest: true` is never turned into a canvas. `MediaViewer` shows "IIIF マニフェスト" (the URL)
  and "Mirador で開く" (same embed link as for generated manifests). No thumbnail: it would need a fetch.
- NAJ info.json `@id` is `.../content/pub/...` while the CSV URL has `.../content/item/...`; both answer, we keep the CSV form.
- Open: NAJ rows carry both a 300 px `image` thumbnail and the `iiif_info` file, so their manifests have two canvases per record.
- Collection card covers (`collectionSummary` in data.ts) still use the full JPEG; they need `serviceThumb`.

## 2026-12-11: choosing a viewer for the record page (measured)

Same manifests opened in each viewer: the IIIF cookbook book (v3, 5 pages, image service), one plain 4032x3024 JPEG in a manifest
shaped like ours, and a NAJ manifest (v2, 5 pages). Chrome, 10 Mbit/s, 100 ms latency, CPU slowed 4x, one run each.
Transfer is the viewer's own files with gzip, plus the small manifest and test page. "First image" = the first image response finished.

| | OpenSeadragon 6.1.1 | TIFY 0.36.2 | Mirador 4.3.0 |
|---|---|---|---|
| Transfer | 87 KB | 142 KB | 566 KB |
| First image, book, desktop / phone width | 0.76 / 0.75 s | 0.87 / 0.65 s | 1.70 / 1.68 s |
| First image, plain JPEG, desktop | 2.0 s | 2.2 s | 3.1 s |
| Reads manifests by itself | no (we turn the manifest into a page list) | yes | yes |
| Page list, zoom buttons, Japanese labels | ours to write | built in | built in |
| Licence | BSD-3-Clause | AGPL-3.0 | Apache-2.0 |

- OpenSeadragon's default WebGL drawer left the book blank at 390 px width in headless Chrome, 3 of 3 runs, although the tiles had loaded.
  With `drawer: "canvas"` it was drawn. Not checked on a real phone.
- The NAJ image server answers 403 to headless Chrome (by user agent), so NAJ was opened once in a normal desktop Chrome (driven by the Claude extension): all three showed it.
- Not checked: behind Cloudflare Access, Safari, touch gestures.

Decided with the user: OpenSeadragon. TIFY was the least work, but AGPL-3.0 would put its terms on every institution that
publishes a site made with this MIT project. Mirador is 6 times heavier than needed for one record; the outside link to it stays.

### Built the same day

- `public/viewer/open.js` (with the page), `viewer.js` and `pages.js` (on the first press); `src/pages/viewer/openseadragon.js.ts` copies
  the npm file and puts the licence text at its top. `ViewerButton.astro` is used by `RecordBody`, so it is also on entries without a page of their own.
- `pages.js` reads Presentation 2 and 3 and takes the first image of each canvas (several images on one canvas are not composed). Tests: `scripts/test/viewer-pages.test.mjs`.
- Own manifests hold the published site's address; when the page is read from another address (local preview) the images are taken from there.
- If `info.json` does not load, the image file is shown instead.
- Rejected: an Astro-processed `<script>` with code splitting. The build failed with "Cannot find the built path for
  /src/components/ViewerButton.astro?astro&type=script" (the map had the absolute path as its key; Astro 7.4.14, cause not looked into). Plain files in `public/` as for the map.
- Checked in headless Chrome at 1280 and 390 px under a sub-path: own images, outside image, v3 service, outside manifest, a 5-page book, full screen,
  Escape and focus return, arrow keys (they do not open the next record), refused manifest, 404, `info.json` down, JavaScript off.
- Checked once in normal desktop Chrome on the NAJ sample (record 2343757, manifest v2, 2 pages): paging and zoom work.
- Deployed the same day. Behind Cloudflare Access it works with the site's own images (MRA site, desktop Chrome).
- Not checked: a real phone, Safari.
