# Serving the public site under a sub-path (Astro `base`)

## 2026-12-10

Goal: the public site (apps/public) must work at https://<owner>.github.io/<repo>/ as well as at the root (TODO 4u).

What changed (apps/public only):
- `astro.config.mjs`: `base` comes from env `BASE_PATH` (default `/`). Example: `BASE_PATH=/archives-lite/`.
- `src/lib/url.ts` (new): `withBase(path)` and `basePrefix`. Data and helpers (`recordHref`, `agentPath`, `manifestPath`, `fileUrl`, ...) still return root-relative site paths; the base is added where a URL is written out (templates, JSON-LD, generated files).
- `src/lib/site.ts`: `absoluteUrl()` now adds the base (site URL + base + path); new `siteRoot`. `seo.ts` `siteUrlFor` delegates to it (it used to add the base itself). IIIF manifests (ids, homepage, provider), RiC-O (`@base` and file links), sitemap, robots, canonical, JSON-LD therefore carry the full URL. EAD3 holds no URLs.
- All `.astro` templates wrap internal `href`/`src`/`action` in `withBase()`.
- `Base.astro` emits `<html data-base="<prefix>">` ("" at the root). `public/*.js` (search, palette, tree, name-filter) read it as `SITE_BASE` and prefix every fetch and generated link. `cite.js` needed no change. Search-index and names.json files keep root-relative hrefs; the scripts add the base. The palette's recent-records key now includes the base, because sites on one github.io origin share localStorage.
- IME handling in palette.js and the `.kbd-field` wrapper were left as they were.

Verification:
- `npm run build -w apps/public` (default) and `BASE_PATH=/archives-lite/ OUT_DIR=... npm run build -w apps/public` both succeed; same 34 pages / file list.
- Base build: no `href|src|action="/..."` lacking `/archives-lite/` in any HTML (the two `data-base="/agents/"` attributes are intentional index paths); sitemap, robots, manifest ids, rico `@base` and file links, canonical all contain `/archives-lite/`.
- Served under `/archives-lite/` with python http.server: home, record, search-index/meta.json, tree/1.json, IIIF manifest, sitemap, agents/names.json, search page all 200; a crawl of every internal link from the home page (52 URLs) found 0 404s.
- Default build still emits root-relative links; `npm test` passes (20/20).

Not verified / left:
- The client scripts were only syntax-checked (`node --check`) and their URLs checked by reading; no browser run under the base (palette, live search, tree expansion, name filter).
- robots.txt under a sub-path has no effect (crawlers read only the domain root); harmless.
- `apps/admin`, `apps/docs`, `scripts/` and any deploy workflow (setting BASE_PATH, `PUBLIC_SITE_URL=https://<owner>.github.io`) are untouched.
- The 404 page links use the base, but GitHub Pages serves 404.html at the domain/repo root only.
