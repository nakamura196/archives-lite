// The picture behind the top page's search area (site.yml hero_image), served at /hero.<ext>.
// build-from-csv copies it beside export.json. One route per extension (pages/[hero].jpg.ts etc.):
// a fixed extension in the route's file name makes Astro treat it as a file, not a page wanting a trailing slash.
import type { APIRoute, GetStaticPaths } from "astro";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { hero } from "./site.ts";
import { exportDir } from "../../export-meta.mjs";

export function heroRoute(ext: "jpg" | "png" | "webp", type: string): { getStaticPaths: GetStaticPaths; GET: APIRoute } {
  return {
    // Only the route for the picture's own extension writes a file; the others write nothing.
    getStaticPaths: () => (hero?.file === `hero.${ext}` ? [{ params: { hero: "hero" } }] : []),
    GET: () => new Response(readFileSync(join(exportDir, `hero.${ext}`)), { headers: { "Content-Type": type } }),
  };
}
