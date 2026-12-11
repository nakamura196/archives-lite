# Map page (/map/)

## 2026-12-10

- `/map/` lists places (records grouped by coordinates rounded to 5 decimals, named after the most common `place`), paged with `PAGE_SIZE`; each place has an OpenStreetMap link and record links. Works without JavaScript.
- With JavaScript, `public/map.js` loads Leaflet and `/map/points.json` and draws an interactive map. Leaflet 1.9.4 is a dependency of apps/public (exact version). maintainers: mourner and 4 others, no install/postinstall scripts, BSD-2-Clause, `npm audit`: 0 vulnerabilities. Its JS and CSS are emitted at build time as `/map/leaflet.js` and `/map/leaflet.css` (endpoints in `src/pages/map/[...d]/`); no CDN.
- Clustering: Leaflet has none built in, and the cluster plugin is another dependency; `map.js` groups points by a 60 px grid recomputed on zoom. Markers are CSS circles (divIcon), so Leaflet's marker images are not needed or shipped.
- Not built when no record has coordinates (rest routes with empty `getStaticPaths`).
- Tiles: OpenStreetMap standard tiles (tile.openstreetmap.org) with attribution. Tile usage policy (https://operations.osmfoundation.org/policies/tiles/): heavy use, bulk download and no-referrer/no-attribution use are not allowed; a very busy site should use its own tile provider. The only third-party host the site contacts is the tile server.
- Not verified in a browser (build output and syntax only).
