// Places for the map page (/map/) and its points file (/map/points.json).
// Records are grouped by coordinates (rounded to 5 decimals, about 1 m); a group is named after
// the most common `place` value among its records. Records without valid coordinates are left out.
// Fields place / latitude / longitude are optional on ArchivalRecord (packages/core/src/model.ts).
import { records, recordHref } from "./data.ts";
import { PAGE_SIZE, pageCount } from "./paging.ts";
import type { ArchivalRecord } from "@archives-lite/core";

export interface PlaceRecord { id: number; title: string; href: string }
export interface Place {
  /** Index in the sorted list; the list page anchor is #p<n>. */
  n: number;
  name: string;
  lat: number;
  lng: number;
  records: PlaceRecord[];
  /** 1-based list page that shows this place (the anchor target of popups). */
  page: number;
}

/** Records shown in a map popup; the rest are reached from the list page. */
export const POPUP_RECORDS = 20;

const num = (v: unknown): number | null => {
  if (v == null || v === "") return null;
  const x = typeof v === "number" ? v : Number(String(v).trim());
  return Number.isFinite(x) ? x : null;
};

// TODO(remove casts): drop `as any` once place/latitude/longitude exist on ArchivalRecord.
function coords(r: ArchivalRecord): { lat: number; lng: number } | null {
  const lat = num((r as any).latitude);
  const lng = num((r as any).longitude);
  if (lat == null || lng == null || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { lat, lng };
}

const collator = new Intl.Collator("ja", { numeric: true });

function build(): Place[] {
  const groups = new Map<string, { lat: number; lng: number; names: Map<string, number>; records: PlaceRecord[] }>();
  for (const r of records) {
    const c = coords(r);
    if (!c) continue;
    const key = `${c.lat.toFixed(5)},${c.lng.toFixed(5)}`;
    let g = groups.get(key);
    if (!g) groups.set(key, (g = { lat: Number(c.lat.toFixed(5)), lng: Number(c.lng.toFixed(5)), names: new Map(), records: [] }));
    const name = typeof (r as any).place === "string" ? (r as any).place.trim() : "";
    if (name) g.names.set(name, (g.names.get(name) ?? 0) + 1);
    g.records.push({ id: r.id, title: r.title, href: recordHref(r) });
  }
  const rows = [...groups.values()].map((g) => ({
    name: [...g.names].sort((a, b) => b[1] - a[1] || collator.compare(a[0], b[0]))[0]?.[0] ?? `${g.lat}, ${g.lng}`,
    lat: g.lat,
    lng: g.lng,
    records: g.records,
  }));
  rows.sort((a, b) => collator.compare(a.name, b.name) || a.lat - b.lat || a.lng - b.lng);
  return rows.map((r, i) => ({ ...r, n: i, page: Math.floor(i / PAGE_SIZE) + 1 }));
}

export const places: Place[] = build();
export const hasCoordinates = places.length > 0;
export const placePages = pageCount(places.length);
export const placesOnPage = (n: number) => places.slice((n - 1) * PAGE_SIZE, n * PAGE_SIZE);

/** OpenStreetMap link for a place. */
export const osmUrl = (p: Pick<Place, "lat" | "lng">) =>
  `https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lng}#map=15/${p.lat}/${p.lng}`;
