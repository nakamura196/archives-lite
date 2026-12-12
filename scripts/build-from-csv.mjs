#!/usr/bin/env node
// Build the public site's data (export.json) from a records CSV, the user format of a CSV-built site.
//
// Usage:
//   node scripts/build-from-csv.mjs <source> [--out DIR] [options]
//
// <source> is one of
//   a folder        holding records.csv (or records.xlsx), and optionally agents.csv, subjects.csv,
//                   files.csv, site.yml and an images/ folder (and the hero_image file site.yml names);
//   a .csv file     records.csv itself (the other files are looked for beside it);
//   an .xlsx file   with sheets named records, agents, subjects, files (records = the first sheet if none is so named);
//   an http(s) URL  a CSV, e.g. a Google Sheets "Publish to the web" link (other files then need the options below).
// CSV files may be UTF-8 (with or without BOM) or Shift_JIS; the encoding is detected.
//
// Options:
//   --out DIR         where export.json goes (default apps/public/data-csv). Also written there:
//                     download/*.csv  the public rows of the source files, as UTF-8 CSV (offered for download);
//                     id-map.json     numbers given to CSV ids, so record URLs stay the same on the next build;
//                     image-sizes.json  sizes of remote images and IIIF info.json, so a rebuild does not refetch.
//   --locations FILE, --container-sizes FILE   shelves and container widths (docs: Locations and shelf report);
//                     only checked here. Never written to the output. `npm run report:locations` makes the staff report.
//   --site FILE, --agents FILE|URL, --subjects FILE|URL, --files FILE|URL, --images DIR
//                     override the files found beside the source.
//   --files-dir DIR   where local images are copied, served as /files/<key> (default <out>/files; apps/public copies
//                     the files export.json names from <dir of EXPORT_FILE>/files and /download into the built site).
//   --offline         do not fetch remote images or info.json (cached sizes are still used).
//   --concurrency N   remote size fetches at a time (default 8). Results are cached in <out>/image-sizes.json.
//   --aspace-bulk FILE  also write the ArchivesSpace "Load via Spreadsheet" CSV (v4.2.1) of one collection;
//                     it adds archival objects under an existing resource (see docs/notes/crosswalk.md).
//   --aspace-root N   which collection (record number in export.json), when there are several;
//   --aspace-ead ID / --aspace-uri URI   the resource in ArchivesSpace (default EAD ID = the root's identifier).
//   --check           validate only; write nothing.
//
// Exit status 1 when there are errors (all are listed, with row and column). Warnings do not stop the build.

import { readFileSync, writeFileSync, existsSync, mkdirSync, copyFileSync, statSync, openSync, readSync, closeSync } from "node:fs";
import { dirname, join, resolve, basename } from "node:path";
import { fileURLToPath } from "node:url";
import { csvToExport, decodeText, parseCsv, readSiteConfig, stringifyCsv, toTable, googleSheetsCsvUrl, exportToAspaceBulk, internalColumnIndexes } from "../packages/core/src/index.ts";
import { readXlsx } from "./lib/xlsx.mjs";
import { imageSize } from "./lib/image-size.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const isUrl = (s) => /^https?:\/\//i.test(s ?? "");

/** Read a source into named tables: { tables: Map<name, {table, encoding}>, dir } */
async function loadSource(src, name) {
  if (isUrl(src)) {
    const url = googleSheetsCsvUrl(src);
    const res = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(60_000) });
    if (!res.ok) throw new Error(`${src}: HTTP ${res.status}`);
    const type = res.headers.get("content-type") ?? "";
    if (/text\/html/i.test(type)) throw new Error(`${src}: the server sent a web page, not CSV (is the sheet published, or shared with "anyone with the link"?)`);
    const bytes = new Uint8Array(await res.arrayBuffer());
    const { text, encoding } = decodeText(bytes);
    return { table: toTable(name, parseCsv(text)), encoding };
  }
  const bytes = readFileSync(src);
  const { text, encoding } = decodeText(bytes);
  return { table: toTable(basename(src), parseCsv(text)), encoding };
}

export async function buildFromCsv(argv) {
  const opt = (n) => (argv.includes(n) ? argv[argv.indexOf(n) + 1] : null);
  const source = argv.find((a, i) => !a.startsWith("--") && !(i > 0 && argv[i - 1].startsWith("--") && !["--offline", "--check"].includes(argv[i - 1])));
  if (!source) throw new Error("usage: build-from-csv.mjs <folder|records.csv|records.xlsx|URL> [--out DIR] [--site site.yml] [--offline] [--check]");
  const outDir = resolve(opt("--out") ?? join(root, "apps", "public", "data-csv"));
  // Beside export.json: apps/public copies the files it names from there into the site (files in public/files
  // would be deleted by a later D1 export).
  const filesDir = resolve(opt("--files-dir") ?? join(outDir, "files"));
  const concurrency = Math.max(1, Number(opt("--concurrency") ?? 8) || 8);
  const offline = argv.includes("--offline");
  const checkOnly = argv.includes("--check");
  const log = [];
  const say = (m) => (log.push(m), console.log(m));

  // ---- read the tables
  const tables = {}; // records, agents, subjects, files -> { table, encoding, from }
  let dir = null; // folder of the source, for the files beside it
  const sourceIsDir = !isUrl(source) && existsSync(source) && statSync(source).isDirectory();
  if (sourceIsDir) dir = resolve(source);
  else if (!isUrl(source)) dir = dirname(resolve(source));
  const xlsxPath = sourceIsDir ? (existsSync(join(dir, "records.xlsx")) ? join(dir, "records.xlsx") : null) : /\.xlsx$/i.test(source) ? resolve(source) : null;
  const sourceIsDirWithCsv = sourceIsDir && existsSync(join(dir, "records.csv"));
  if (xlsxPath && !sourceIsDirWithCsv) {
    const sheets = readXlsx(readFileSync(xlsxPath));
    for (const kind of ["records", "agents", "subjects", "files"]) {
      const s = sheets.find((x) => x.name.trim().toLowerCase() === kind) ?? (kind === "records" ? sheets[0] : null);
      if (s) tables[kind] = { table: toTable(`${basename(xlsxPath)} sheet "${s.name}"`, s.rows), encoding: "xlsx", from: xlsxPath };
    }
  } else {
    const recordsSrc = sourceIsDir ? join(dir, "records.csv") : source;
    if (!isUrl(recordsSrc) && !existsSync(recordsSrc)) throw new Error(`${recordsSrc} not found`);
    tables.records = { ...(await loadSource(recordsSrc, "records.csv")), from: recordsSrc };
  }
  for (const kind of ["agents", "subjects", "files"]) {
    const given = opt(`--${kind}`);
    const beside = dir ? join(dir, `${kind}.csv`) : null;
    const src = given ?? (beside && existsSync(beside) && !tables[kind] ? beside : null);
    if (src) tables[kind] = { ...(await loadSource(isUrl(src) ? src : resolve(src), `${kind}.csv`)), from: src };
  }
  // Shelves (locations.csv) and container widths (container_sizes.csv): read for the build warnings and, with publish_locations,
  // the shelf labels. They are not in `tables`, so they are never offered for download or copied into the site.
  const shelfTables = {};
  const shelfFiles = { locations: ["locations", "--locations"], containerSizes: ["container_sizes", "--container-sizes"] };
  for (const [key, [base, flag]] of Object.entries(shelfFiles)) {
    const given = opt(flag);
    const beside = dir ? join(dir, `${base}.csv`) : null;
    if (given || (beside && existsSync(beside))) {
      const from = given ?? beside;
      shelfTables[key] = (await loadSource(isUrl(from) ? from : resolve(from), `${base}.csv`)).table;
    } else if (xlsxPath && !sourceIsDirWithCsv) {
      const s = readXlsx(readFileSync(xlsxPath)).find((x) => x.name.trim().toLowerCase() === base);
      if (s) shelfTables[key] = toTable(`${basename(xlsxPath)} sheet "${s.name}"`, s.rows);
    }
    if (shelfTables[key]) say(`read ${base}: ${shelfTables[key].rows.length} rows`);
  }
  for (const [k, t] of Object.entries(tables)) say(`read ${k}: ${t.table.rows.length} rows (${t.encoding}) from ${t.from}`);

  const sitePath = opt("--site") ?? (dir && existsSync(join(dir, "site.yml")) ? join(dir, "site.yml") : null);
  let siteText = null;
  if (sitePath) siteText = isUrl(sitePath) ? await (await fetch(sitePath)).text() : readFileSync(sitePath, "utf8");
  else say("note: no site.yml; using defaults");
  let site;
  const errors = [];
  try {
    const r = readSiteConfig(siteText);
    site = r.site;
    errors.push(...r.errors);
  } catch (e) {
    errors.push(e.message);
    site = readSiteConfig(null).site;
  }
  const imagesDir = resolve(opt("--images") ?? (dir ? join(dir, "images") : "images"));

  // ---- convert
  const idMapPath = join(outDir, "id-map.json");
  const idMap = existsSync(idMapPath) ? JSON.parse(readFileSync(idMapPath, "utf8")) : null;
  const result = csvToExport(
    { records: tables.records.table, agents: tables.agents?.table, subjects: tables.subjects?.table, files: tables.files?.table, locations: shelfTables.locations, containerSizes: shelfTables.containerSizes, site },
    { idMap },
  );
  errors.push(...result.errors);
  const warnings = [...result.warnings];

  // Local images must exist.
  for (const f of result.localFiles) {
    const p = join(imagesDir, f.path);
    if (!existsSync(p)) errors.push(`image "${f.path}" not found in ${imagesDir}`);
  }
  // site.yml hero_image: a file beside site.yml. Large pictures slow the top page, so warn above 500 KB.
  let heroSrc = null;
  if (site.hero_image) {
    if (!sitePath || isUrl(sitePath)) errors.push(`site.yml: hero_image needs a site.yml on disk (the picture is looked for beside it)`);
    else {
      heroSrc = join(dirname(resolve(sitePath)), site.hero_image);
      if (!existsSync(heroSrc)) errors.push(`site.yml: hero_image "${site.hero_image}" not found beside site.yml (${dirname(resolve(sitePath))})`);
      else if (statSync(heroSrc).size > 500 * 1024) warnings.push(`hero_image "${site.hero_image}" is ${Math.round(statSync(heroSrc).size / 1024)} KB; about 1600 px wide and under 300 KB keeps the top page fast`);
    }
  }
  for (const w of warnings) console.warn(`warning: ${w}`);
  if (errors.length) {
    for (const e of errors) console.error(`error: ${e}`);
    return { ok: false, errors, warnings };
  }
  const data = result.data;
  say(`${data.records.length} public records of ${tables.records.table.rows.length} rows, ${data.agents.length} agents, ${data.subjects.length} subjects, ${data.digitalObjects.length} files`);
  if (checkOnly) return { ok: true, errors, warnings, data };

  // ---- local images: copy, and read their sizes
  for (const f of result.localFiles) {
    const from = join(imagesDir, f.path);
    const to = join(filesDir, f.key);
    mkdirSync(dirname(to), { recursive: true });
    if (!(existsSync(to) && statSync(to).size === statSync(from).size)) copyFileSync(from, to);
    f.object.size = statSync(from).size;
    const fd = openSync(from, "r");
    const buf = Buffer.alloc(Math.min(1024 * 1024, f.object.size));
    readSync(fd, buf, 0, buf.length, 0);
    closeSync(fd);
    const size = imageSize(buf);
    if (size) [f.object.width, f.object.height] = size;
  }

  // ---- remote images and IIIF info.json: sizes, cached by URL
  const cachePath = join(outDir, "image-sizes.json");
  const cache = existsSync(cachePath) ? JSON.parse(readFileSync(cachePath, "utf8")) : {};
  let fetched = 0;
  const noSize = [];
  // One object at a time is slow for thousands of remote images (one HTTP round trip each), so they are
  // fetched `concurrency` at a time. Objects with the same URL share one fetch.
  const pending = new Map();
  const once = (key, fn) => {
    if (!pending.has(key)) pending.set(key, fn());
    return pending.get(key);
  };
  async function sizeOf(d) {
    if (d.r2_key || d.iiif_manifest) return;
    try {
      if (d.iiif_service) {
        const key = `info:${d.iiif_service}`;
        let info = cache[key];
        if (!info && !offline) {
          info = await once(key, async () => {
            const res = await fetch(`${d.iiif_service}/info.json`, { signal: AbortSignal.timeout(30_000) });
            if (!res.ok) throw new Error(`info.json: HTTP ${res.status}`);
            const j = await res.json();
            const v3 = j.type === "ImageService3" || String(j["@context"] ?? "").includes("/image/3/");
            const v = { width: j.width, height: j.height, type: v3 ? "ImageService3" : "ImageService2" };
            if (!(v.width > 0 && v.height > 0)) throw new Error("info.json has no width/height");
            cache[key] = v;
            fetched++;
            return v;
          });
        }
        if (!info) throw new Error("not fetched (--offline)");
        d.width = info.width;
        d.height = info.height;
        d.iiif_service_type = info.type;
        if (info.type === "ImageService2") d.url = `${d.iiif_service}/full/full/0/default.jpg`;
      } else if (d.url) {
        let size = cache[d.url];
        if (!size && !offline) {
          size = await once(d.url, async () => {
            const v = await remoteSize(d);
            if (v) cache[d.url] = v;
            fetched++;
            return v;
          });
        }
        if (!size) throw new Error(offline ? "not fetched (--offline)" : "size not found in the header");
        [d.width, d.height] = size;
        d.mime ??= cache[`mime:${d.url}`] ?? null;
      }
    } catch (e) {
      noSize.push(`${d.iiif_service ?? d.url}: ${e.message}`);
    }
  }
  const queue = [...data.digitalObjects];
  const started = Date.now();
  await Promise.all(Array.from({ length: concurrency }, async () => {
    while (queue.length) await sizeOf(queue.shift());
  }));
  // Many images without a size (e.g. --offline on a large sheet) would flood the terminal: show a few.
  for (const m of noSize.slice(0, 5)) console.warn(`warning: no image size for ${m} (no IIIF manifest for it)`);
  if (noSize.length > 5) console.warn(`warning: ... and ${noSize.length - 5} more images without a size`);
  if (fetched) say(`fetched ${fetched} remote sizes in ${((Date.now() - started) / 1000).toFixed(1)} s (${concurrency} at a time)`);

  async function remoteSize(d) {
    const res = await fetch(d.url, { headers: { Range: "bytes=0-65535" }, signal: AbortSignal.timeout(30_000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const type = (res.headers.get("content-type") ?? "").split(";")[0].trim();
    if (type && !/^(image\/|application\/octet-stream)/i.test(type)) throw new Error(`not an image (${type})`);
    if (/^image\//.test(type)) cache[`mime:${d.url}`] = type;
    const chunks = [];
    let total = 0;
    for await (const chunk of res.body) {
      chunks.push(chunk);
      total += chunk.length;
      const size = imageSize(Buffer.concat(chunks));
      if (size) return size;
      if (total >= 1024 * 1024) break;
    }
    return null;
  }

  // ---- downloads: the public rows of each source table, as UTF-8 CSV with BOM (opens in Excel)
  const download = {};
  mkdirSync(join(outDir, "download"), { recursive: true });
  for (const [kind, t] of Object.entries(tables)) {
    const keep = new Set(result.publicRows[kind]);
    let rows = t.table.rows.filter((_, i) => keep.has(i));
    let header = t.table.header;
    // location and container_barcode are internal: without publish_locations in site.yml the copy leaves them out.
    if (kind === "records" && !site.publish_locations) {
      const drop = new Set(internalColumnIndexes(header));
      if (drop.size) {
        header = header.filter((_, i) => !drop.has(i));
        rows = rows.map((r) => r.filter((_, i) => !drop.has(i)));
      }
    }
    if (kind !== "records" && rows.length === 0) continue;
    const file = `download/${kind}.csv`;
    writeFileSync(join(outDir, file), "﻿" + stringifyCsv([header, ...rows]));
    download[kind] = file;
  }
  data.download = download;

  mkdirSync(outDir, { recursive: true });
  writeFileSync(cachePath, JSON.stringify(cache, null, 1));
  writeFileSync(idMapPath, JSON.stringify(result.idMap, null, 1));
  writeFileSync(join(outDir, "export.json"), JSON.stringify(data));
  if (heroSrc && data.site?.hero) copyFileSync(heroSrc, join(outDir, data.site.hero.file));
  say(`wrote ${join(outDir, "export.json")} (${fetched} remote sizes fetched, ${result.localFiles.length} local images in ${filesDir})`);
  // Site name, agency, base, url and theme are read from export.json's site block.
  say(`build: EXPORT_FILE=${join(outDir, "export.json")} npm run build -w apps/public`);

  const aspaceFile = opt("--aspace-bulk");
  if (aspaceFile) {
    const rootOpt = opt("--aspace-root");
    const bulk = exportToAspaceBulk(data, {
      rootId: rootOpt != null ? Number(rootOpt) : undefined,
      eadId: opt("--aspace-ead") ?? undefined,
      resourceUri: opt("--aspace-uri") ?? undefined,
    });
    writeFileSync(resolve(aspaceFile), "\ufeff" + bulk.csv);
    for (const p of bulk.problems) console.warn(`aspace-bulk: ${p}`);
    say(`wrote ${resolve(aspaceFile)} (ArchivesSpace bulk import, ${bulk.rows} archival objects under the existing resource)`);
  }
  return { ok: true, errors, warnings, data, outDir };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const r = await buildFromCsv(process.argv.slice(2));
    process.exit(r.ok ? 0 : 1);
  } catch (e) {
    console.error(`error: ${e.message}`);
    process.exit(1);
  }
}
