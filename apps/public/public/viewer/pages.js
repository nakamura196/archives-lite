// Turns a IIIF manifest (Presentation API 2 or 3) into the list of pages the viewer shows.
// Pure: no DOM and no imports, so it is tested directly with node:test (scripts/test/viewer-pages.test.mjs).

/**
 * @typedef {object} ViewerPage
 * @property {string} label
 * @property {string | null} info   info.json of the Image API service, for zooming by tiles; null when there is none
 * @property {string | null} image  the image file itself, used without a service or when the service does not answer
 */

const list = (v) => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v]);
const idOf = (o) => o?.id ?? o?.["@id"] ?? null;

/** A label in either version: "x", {"@value": "x"}, {"ja": ["x"]} or an array of these. Japanese first. */
function text(v) {
  if (typeof v === "string") return v;
  if (Array.isArray(v)) return text(v.find((x) => x?.["@language"] === "ja") ?? v[0]);
  if (!v || typeof v !== "object") return "";
  if (typeof v["@value"] === "string") return v["@value"];
  return text(v.ja ?? v.none ?? Object.values(v)[0]);
}

// Other services (search, login) can stand in the same list: only an Image API service will do.
function infoUrl(body) {
  const svc = list(body.service).find((s) =>
    /ImageService/.test(String(s?.type ?? s?.["@type"] ?? "")) ||
    /\/api\/image\//.test([s?.["@context"], ...list(s?.profile)].filter((x) => typeof x === "string").join(" ")));
  const id = idOf(svc);
  return id ? id.replace(/\/(info\.json)?$/, "") + "/info.json" : null;
}

// "Choice" offers several versions of one image (v3: items, v2: default); the first one is shown.
const firstChoice = (b) =>
  !b ? undefined : (b.type ?? b["@type"]) === "Choice" ? list(b.items)[0] : b["@type"] === "oa:Choice" ? b.default : b;

/** @returns {ViewerPage[]} */
export function manifestPages(m) {
  const v2 = Array.isArray(m?.sequences);
  const canvases = v2 ? list(m.sequences[0]?.canvases) : list(m?.items).filter((c) => c?.type === "Canvas");
  return canvases.flatMap((c) => {
    const body = firstChoice(v2 ? list(c.images)[0]?.resource : list(list(list(c.items)[0]?.items)[0]?.body)[0]);
    if (!body) return [];
    const page = { label: text(c.label), info: infoUrl(body), image: idOf(body) };
    return page.info || page.image ? [page] : [];
  });
}

/**
 * Our own manifests carry absolute addresses of the published site. On another address (a local preview,
 * a moved site) the images are taken from the site being read instead.
 */
export function onThisSite(pages, manifestId, origin) {
  let published;
  try { published = new URL(manifestId ?? "").origin; } catch { return pages; }
  if (published === origin) return pages;
  return pages.map((p) => ({ ...p, image: p.image?.startsWith(published + "/") ? origin + p.image.slice(published.length) : p.image }));
}
