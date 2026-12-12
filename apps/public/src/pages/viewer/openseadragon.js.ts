// OpenSeadragon's script, copied from the npm package at build time so the site loads nothing from a CDN.
// Its licence (BSD-3-Clause) must go with every copy, so the full text is put at the top of the file.
import type { APIRoute } from "astro";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

// The package's entry is build/openseadragon/openseadragon.js.
const entry = createRequire(import.meta.url).resolve("openseadragon");

export const GET: APIRoute = () => {
  const licence = readFileSync(join(entry, "../../../LICENSE.txt"), "utf8");
  const script = readFileSync(join(entry, "../openseadragon.min.js"), "utf8");
  return new Response(`/*!\n${licence}*/\n${script}`, { headers: { "Content-Type": "text/javascript" } });
};
