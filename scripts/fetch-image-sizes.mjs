#!/usr/bin/env node
// Fill <folder>/image-sizes.json with the sizes of the images named in <folder>/records.csv (column `image`),
// separately from the build, so a build never waits on a remote image server.
// Usage: node scripts/fetch-image-sizes.mjs <folder> [--concurrency N]   (default 4)
// Only images not yet in the cache are fetched; progress is saved every 200 images, so it can be stopped
// and run again. Commit the updated image-sizes.json; the next build (IMAGE_SIZES=cache-only) uses it.
// Each image is fetched whole: thumbnails are small, and a Range request to some servers (NAJ) waits for
// bytes that never come.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseCsv } from "../packages/core/src/csv/text.ts";
import { imageSize } from "./lib/image-size.mjs";

const args = process.argv.slice(2);
const folder = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--concurrency");
if (!folder) {
  console.error("usage: node scripts/fetch-image-sizes.mjs <folder> [--concurrency N]");
  process.exit(1);
}
const ci = args.indexOf("--concurrency");
const concurrency = Math.max(1, Number(ci >= 0 ? args[ci + 1] : 4) || 4);
const dir = resolve(folder);
const cachePath = join(dir, "image-sizes.json");
const cache = existsSync(cachePath) ? JSON.parse(readFileSync(cachePath, "utf8")) : {};

const [header, ...rows] = parseCsv(readFileSync(join(dir, "records.csv"), "utf8").replace(/^﻿/, ""));
const col = header.indexOf("image");
if (col < 0) {
  console.log("records.csv has no image column: nothing to fetch");
  process.exit(0);
}
const urls = [...new Set(rows.map((r) => (r[col] ?? "").trim()).filter((u) => /^https?:\/\//.test(u)))].filter((u) => !cache[u]);
console.log(`${urls.length} images to fetch, ${concurrency} at a time`);

let done = 0;
const failed = [];
const started = Date.now();
const save = () => writeFileSync(cachePath, JSON.stringify(cache, null, 1));
await Promise.all(Array.from({ length: concurrency }, async () => {
  while (urls.length) {
    const url = urls.shift();
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const type = (res.headers.get("content-type") ?? "").split(";")[0].trim();
      const size = imageSize(Buffer.from(await res.arrayBuffer()));
      if (!size) throw new Error("size not found");
      cache[url] = size;
      if (/^image\//.test(type)) cache[`mime:${url}`] = type;
    } catch (e) {
      failed.push(`${url}: ${e.message}`);
    }
    if (++done % 200 === 0) {
      save();
      console.log(`${done} done, ${failed.length} failed, ${((Date.now() - started) / 1000).toFixed(0)} s`);
    }
  }
}));
save();
for (const f of failed.slice(0, 10)) console.warn(`warning: ${f}`);
if (failed.length > 10) console.warn(`warning: ... and ${failed.length - 10} more`);
console.log(`finished: ${done - failed.length} sizes added, ${failed.length} failed (run again to retry), ${((Date.now() - started) / 1000).toFixed(0)} s`);
