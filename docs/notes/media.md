# Media viewers for non-image digital objects

## 2026-12-10

- Added `apps/public/src/lib/media.ts` (pure detection), `components/MediaViewer.astro`, and use in `pages/digital/[id].astro`.
- Detection order: (1) external (non-R2) URL on youtube / youtu.be / vimeo hosts, (2) MIME type, (3) extension of r2_key / url / href, else "other".
  A generic MIME such as application/octet-stream falls through to the extension.
- Embeds: `youtube-nocookie.com/embed/<id>`, `player.vimeo.com/video/<id>?dnt=1` (+ `h=` for unlisted), `loading="lazy"`, `title`.
  Ids are validated, so no arbitrary URL is ever put into an iframe.
- Works without JS: `<object>` (PDF), `<audio controls>`, `<video controls>`; every kind keeps a download link with file name and size.
- IIIF: no change needed. Manifests already require an image with known width/height (`isManifestImage`), so non-image objects are never emitted.
- Not verified: rendering in a browser; PDF `<object>` behaviour on mobile Safari (shows the fallback text there).
