// Points of the map (/map/points.json), read by public/map.js. Not built without coordinates.
// Each point: place name, position, record count, the first POPUP_RECORDS records as [title, href]
// (href without the site base; the script adds it) and the list page and anchor of the full list.
import type { APIRoute } from "astro";
import { places, hasCoordinates, POPUP_RECORDS } from "../../../lib/map.ts";
import { pagePath } from "../../../lib/paging.ts";

export function getStaticPaths() {
  return hasCoordinates ? [{ params: { d: undefined } }] : [];
}

export const GET: APIRoute = () => {
  const points = places.map((p) => ({
    name: p.name,
    lat: p.lat,
    lng: p.lng,
    n: p.records.length,
    records: p.records.slice(0, POPUP_RECORDS).map((r) => [r.title, r.href]),
    list: `${pagePath("/map/", p.page)}#p${p.n}`,
  }));
  return new Response(JSON.stringify(points), { headers: { "Content-Type": "application/json" } });
};
