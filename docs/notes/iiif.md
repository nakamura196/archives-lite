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
