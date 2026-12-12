// Output of the shelf report (see locations.ts): two CSV files and one self-contained HTML page, for staff.
// The report holds shelf locations, so it is written by a command-line tool outside the site's output, never by the build.

import type { ShelfContainer, ShelfReport, ShelfRow } from "./locations.ts";
import { stringifyCsv } from "./text.ts";

const num = (n: number | null) => (n == null ? "" : String(Math.round(n * 100) / 100));
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** What the free space of a shelf means: exact, an upper bound (some containers have no width), over capacity, or unknown. */
export function shelfStatus(s: ShelfRow): "unknown_capacity" | "over_capacity" | "free_at_most" | "free" {
  if (s.free == null) return "unknown_capacity";
  if (s.free < 0) return "over_capacity";
  return s.unknownSize ? "free_at_most" : "free";
}

/** One row per shelf. Widths in mm. `free_mm` is empty when the capacity is unknown, and an upper bound for "free_at_most". */
export function shelvesCsv(r: ShelfReport): string {
  const head = ["code", "label", "capacity_mm", "containers", "used_mm", "containers_of_unknown_width", "free_mm", "status"];
  return stringifyCsv([head, ...r.shelves.map((s) => [s.code, s.label, num(s.capacity), s.containers.length, num(s.used), s.unknownSize, num(s.free), shelfStatus(s)])]);
}

type Status = "ok" | "no_location" | "unknown_code" | "conflict";
/** One row per container, counted once however many records share it. */
export function containersCsv(r: ShelfReport): string {
  const head = ["container", "type", "barcode", "collection", "width_mm", "records", "location", "other_locations", "status"];
  const rows: (string | number)[][] = [];
  const add = (f: ShelfContainer, status: Status) => rows.push([f.name, f.type, f.barcode ?? "", f.collection, num(f.width), f.records, f.codes[0] ?? "", f.codes.slice(1).join("; "), status]);
  for (const s of r.shelves) for (const f of s.containers) add(f, f.codes.length > 1 ? "conflict" : "ok");
  for (const u of r.unknownCodes) for (const f of u.containers) add(f, f.codes.length > 1 ? "conflict" : "unknown_code");
  for (const f of r.noLocation) add(f, "no_location");
  return stringifyCsv([head, ...rows]);
}

const T = {
  en: {
    title: "Shelf report", warn: "For staff only. This page lists shelf locations: do not put it on the public site.",
    summary: "Summary", shelves: "Shelves", free: "Free", noLocation: "Containers without a location", unknownCodes: "Location codes not in locations.csv",
    conflicts: "Containers with more than one location (counted once, on the first)", mismatches: "Records whose locations do not pair with their containers",
    unknownTypes: "Container types with no width (their space is not counted)", none: "None.", code: "Code", label: "Label", capacity: "Capacity (mm)", containers: "Containers",
    used: "Used (mm)", unknownWidth: "Of unknown width", freeMm: "Free (mm)", status: "Status", container: "Container", barcode: "Barcode", collection: "Collection", width: "Width (mm)", records: "Records",
    s: { unknown_capacity: "capacity unknown", over_capacity: "over capacity", free_at_most: "at most (some widths unknown)", free: "room left" },
    count: (a: number, b: number, c: number) => `${a} containers; ${b} shelves; ${c} containers without a location.`,
  },
  ja: {
    title: "棚の報告", warn: "職員専用です。保管場所が載っているので、公開サイトには置かないでください。",
    summary: "概要", shelves: "棚ごとの状況", free: "空き", noLocation: "保管場所のない容器", unknownCodes: "locations.csv にない場所コード",
    conflicts: "場所が二つ以上ある容器（最初の場所に一度だけ数えています）", mismatches: "場所の数が容器の数と合わない記述",
    unknownTypes: "幅がわからない容器の種類（場所の計算に入っていません）", none: "ありません。", code: "コード", label: "名称", capacity: "容量 (mm)", containers: "容器",
    used: "使用 (mm)", unknownWidth: "幅不明", freeMm: "空き (mm)", status: "状態", container: "容器", barcode: "バーコード", collection: "コレクション", width: "幅 (mm)", records: "記述",
    s: { unknown_capacity: "容量不明", over_capacity: "容量超過", free_at_most: "多くてもこれだけ（幅不明の容器あり）", free: "余裕あり" },
    count: (a: number, b: number, c: number) => `容器 ${a} 個、棚 ${b} か所、保管場所のない容器 ${c} 個。`,
  },
};

/** A single HTML page (no script, no external file). `lang` picks English or Japanese wording. */
export function reportHtml(r: ShelfReport, lang: "en" | "ja" = "en", generated = ""): string {
  const t = T[lang];
  const table = (head: string[], rows: string[][]) =>
    rows.length ? `<table><thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows.map((x) => `<tr>${x.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>` : `<p>${t.none}</p>`;
  const cont = (f: ShelfContainer) => [f.name, f.barcode ?? "", f.collection, num(f.width), String(f.records)];
  const contHead = [t.container, t.barcode, t.collection, t.width, t.records];
  const section = (h: string, body: string) => `<h2>${esc(h)}</h2>${body}`;
  const body = [
    `<p class="warn">${esc(t.warn)}</p>`,
    `<p>${esc(t.count(r.containers, r.shelves.length, r.noLocation.length))}${generated ? ` ${esc(generated)}` : ""}</p>`,
    section(t.shelves, table([t.code, t.label, t.capacity, t.containers, t.used, t.unknownWidth, t.freeMm, t.status], r.shelves.map((s) => [s.code, s.label, num(s.capacity), String(s.containers.length), num(s.used), String(s.unknownSize), num(s.free), t.s[shelfStatus(s)]]))),
    section(t.noLocation, table(contHead, r.noLocation.map(cont))),
    section(t.unknownCodes, table([t.code, ...contHead], r.unknownCodes.flatMap((u) => u.containers.map((f) => [u.code, ...cont(f)])))),
    section(t.conflicts, table([...contHead, t.code], r.conflicts.map((f) => [...cont(f), f.codes.join(" / ")]))),
    section(t.mismatches, r.mismatches.length ? `<ul>${r.mismatches.map((m) => `<li>${esc(m)}</li>`).join("")}</ul>` : `<p>${t.none}</p>`),
    section(t.unknownTypes, r.unknownTypes.length ? `<p>${esc(r.unknownTypes.join(", "))}</p>` : `<p>${t.none}</p>`),
  ].join("\n");
  return `<!doctype html>\n<html lang="${lang}"><head><meta charset="utf-8"><meta name="robots" content="noindex,nofollow"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(t.title)}</title>
<style>body{font:15px/1.5 system-ui,sans-serif;margin:2rem;max-width:70rem}table{border-collapse:collapse;margin:.5rem 0 1.5rem}th,td{border:1px solid #bbb;padding:.25rem .6rem;text-align:left}th{background:#f0f0f0}.warn{background:#fff3cd;border:1px solid #d6b656;padding:.5rem .8rem}</style></head>
<body><h1>${esc(t.title)}</h1>\n${body}\n</body></html>\n`;
}
