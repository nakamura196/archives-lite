#!/usr/bin/env node
// Draw a site's link-preview image (1200x630 PNG) with its name and agency from site.yml, and write it to
// <folder>/og-image.png. The build (build-site.mjs) then serves it as /og.png, the image every page without a
// picture of its own shows when shared. Run it once and commit the PNG: the build itself draws nothing, so
// it needs no fonts. You may also put any 1200x630 PNG of your own at <folder>/og-image.png instead.
//
// Usage: node scripts/make-og-image.mjs <folder> [--font "Hiragino Sans"]
// Text is laid out by sharp (Pango), so the font is a family installed on this machine. The default
// tries Hiragino Sans (macOS), then Noto Sans CJK JP (Linux).

import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import sharp from "sharp";
import { readSiteConfig } from "../packages/core/src/index.ts";

const args = process.argv.slice(2);
const folder = args.find((a) => !a.startsWith("--") && args[args.indexOf(a) - 1] !== "--font");
if (!folder) {
  console.error('usage: node scripts/make-og-image.mjs <folder> [--font "Family Name"]');
  process.exit(1);
}
const fontArg = args.includes("--font") ? args[args.indexOf("--font") + 1] : null;
const family = fontArg ?? "Hiragino Sans, Noto Sans CJK JP, sans-serif";
const dir = resolve(folder);
const { site } = readSiteConfig(readFileSync(join(dir, "site.yml"), "utf8"));

const W = 1200, H = 630, BLUE = "#17709d", SOFT = "#e7f3fa", GREY = "#4a5a6a";
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// The archival-box icon of make-icons.py, on its 64-unit grid.
const icon = (x, y, size) => {
  const s = size / 64;
  const r = (a, b, c, d, rad, fill) =>
    `<rect x="${x + a * s}" y="${y + b * s}" width="${(c - a) * s}" height="${(d - b) * s}" rx="${rad * s}" fill="${fill}"/>`;
  return r(0, 0, 64, 64, 12, BLUE) + r(10, 14, 54, 26, 2, "#fff") + r(13, 29, 51, 53, 3, SOFT) + r(24, 35, 40, 41, 3, BLUE);
};
const ground = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="${SOFT}"/>` +
    `<rect width="${W}" height="12" fill="${BLUE}"/>${icon(80, 80, 120)}</svg>`,
);

// Pango lays out and wraps the text; the name gets at most three lines at 68 px, the agency one line below.
const text = (markup, width) =>
  sharp({ text: { text: markup, font: family, width, dpi: 72, rgba: true, wrap: "word-char", spacing: 12 } }).png().toBuffer();
const name = await text(`<span foreground="${BLUE}" weight="bold" size="68pt">${esc(site.name)}</span>`, W - 160);
const agency = site.agency
  ? await text(`<span foreground="${GREY}" size="38pt">${esc(site.agency)}</span>`, W - 160)
  : null;
const nameH = Math.min((await sharp(name).metadata()).height ?? 0, 260);

const layers = [{ input: await sharp(name).extract({ left: 0, top: 0, width: (await sharp(name).metadata()).width, height: nameH }).toBuffer(), left: 80, top: 240 }];
if (agency) layers.push({ input: agency, left: 80, top: 240 + nameH + 30 });
const out = join(dir, "og-image.png");
await sharp(ground).composite(layers).png({ compressionLevel: 9 }).toFile(out);
console.log(`wrote ${out}`);
