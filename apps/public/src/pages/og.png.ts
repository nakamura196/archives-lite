// The site's default link-preview image (1200x630): og-image.png from the site folder when it has one
// (env PUBLIC_OG_IMAGE_FILE, set by scripts/build-site.mjs; draw one with scripts/make-og-image.mjs),
// otherwise the generic public/og-default.png. Record pages with a picture use that picture instead.
import type { APIRoute } from "astro";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

export const GET: APIRoute = () => {
  const own = (process.env.PUBLIC_OG_IMAGE_FILE ?? "").trim();
  // cwd is apps/public during the build (Astro bundles this module, so import.meta.url is not the source path).
  const file = own && existsSync(own) ? own : resolve(process.cwd(), "public", "og-default.png");
  return new Response(readFileSync(file), { headers: { "Content-Type": "image/png" } });
};
