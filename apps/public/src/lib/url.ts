// Base-aware site paths. `base` comes from astro.config.mjs (env BASE_PATH), so the site can be
// served from a sub-path such as https://<owner>.github.io/<repo>/. Site paths in data and helpers
// stay root-relative ("/records/1/"); they get the base only where they are written out.

/** Astro's base without a trailing slash: "" at the root, "/archives-lite" under a sub-path. */
export const basePrefix = import.meta.env.BASE_URL.replace(/\/+$/, "");

/** Prefixes a site path ("/records/1/") with the base. Absolute URLs, "#x" and "//host" pass through. */
export const withBase = (path: string) => {
  if (!path.startsWith("/") || path.startsWith("//")) return /^[a-z][a-z0-9+.-]*:|^#|^\?/i.test(path) ? path : basePrefix + "/" + path;
  return basePrefix + path;
};
