// Leaflet's script, copied from the npm package at build time so the site loads nothing from a CDN.
import type { APIRoute } from "astro";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { hasCoordinates } from "../../../lib/map.ts";

export function getStaticPaths() {
  return hasCoordinates ? [{ params: { d: undefined } }] : [];
}

export const GET: APIRoute = () =>
  new Response(readFileSync(createRequire(import.meta.url).resolve("leaflet/dist/leaflet.js")), {
    headers: { "Content-Type": "text/javascript" },
  });
