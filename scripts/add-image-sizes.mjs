#!/usr/bin/env node
// Add width and height to the JPEG and PNG rows of an export.json (needed for IIIF manifests).
//
// Usage (also called by export-public.mjs):
//   node scripts/add-image-sizes.mjs [--export apps/public/data/export.json]
//
// Local files (r2_key) are read from apps/public/public/files; external URLs are fetched only
// as far as the header (Range request; if the server ignores it, the stream is read until the
// size is found and cut off at 1 MB). Results are cached by URL in image-sizes.json beside the
// export, so a re-export does not fetch again. A failure only prints a warning.

import { readFileSync, writeFileSync, existsSync, openSync, readSync, closeSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { imageSize } from "./lib/image-size.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const filesDir = join(here, "..", "apps", "public", "public", "files");
const HEAD_BYTES = 64 * 1024;
const MAX_BYTES = 1024 * 1024;

const isJpegOrPng = (d) => /^image\/(jpeg|png)$/i.test(d.mime ?? "") || /\.(jpe?g|png)(\?|#|$)/i.test(d.r2_key ?? d.url ?? "");

function readLocal(key) {
  const path = join(filesDir, key);
  if (!existsSync(path)) return null;
  const fd = openSync(path, "r");
  try {
    for (let len = HEAD_BYTES; ; len *= 4) {
      const buf = Buffer.alloc(Math.min(len, MAX_BYTES));
      const n = readSync(fd, buf, 0, buf.length, 0);
      const size = imageSize(buf.subarray(0, n));
      if (size || n < buf.length || buf.length >= MAX_BYTES) return size;
    }
  } finally {
    closeSync(fd);
  }
}

async function readRemote(url) {
  const res = await fetch(url, { headers: { Range: `bytes=0-${HEAD_BYTES - 1}` }, signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  // A login page behind an access gate answers 200 with HTML: say so instead of "size not found".
  const type = res.headers.get("content-type") ?? "";
  if (type && !/^(image\/|application\/octet-stream)/i.test(type)) throw new Error(`not an image (${type}; behind a login?)`);
  const chunks = [];
  let total = 0;
  // 206: the head only. 200: the server ignored Range; stop reading once the size is known.
  for await (const chunk of res.body) {
    chunks.push(chunk);
    total += chunk.length;
    const size = imageSize(Buffer.concat(chunks));
    if (size) return size;
    if (total >= MAX_BYTES) break;
  }
  return null;
}

export async function addImageSizes(exportPath) {
  const dir = dirname(exportPath);
  const cachePath = join(dir, "image-sizes.json");
  const cache = existsSync(cachePath) ? JSON.parse(readFileSync(cachePath, "utf8")) : {};
  const data = JSON.parse(readFileSync(exportPath, "utf8"));
  let ok = 0;
  let failed = 0;
  for (const d of data.digitalObjects) {
    delete d.width;
    delete d.height;
    if (!isJpegOrPng(d)) continue;
    const key = d.r2_key ? `r2:${d.r2_key}:${d.size}` : d.url;
    try {
      let size = cache[key];
      if (!size) {
        size = d.r2_key ? readLocal(d.r2_key) : /^https?:\/\//i.test(d.url ?? "") ? await readRemote(d.url) : null;
        if (size) cache[key] = size;
      }
      if (!size) throw new Error("size not found in the header");
      [d.width, d.height] = size;
      ok++;
    } catch (e) {
      failed++;
      console.warn(`warning: no image size for file ${d.id} (${d.r2_key ?? d.url}): ${e.message}`);
    }
  }
  writeFileSync(cachePath, JSON.stringify(cache));
  writeFileSync(exportPath, JSON.stringify(data));
  console.log(`image sizes: ${ok} found, ${failed} failed`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf("--export");
  await addImageSizes(resolve(i > 0 ? process.argv[i + 1] : join(here, "..", "apps", "public", "data", "export.json")));
}
