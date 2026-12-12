#!/usr/bin/env node
// Build a CSV-driven site: convert the folder SITE_DIR (default site/) with build-from-csv.mjs,
// then build apps/public from the result.
//
// Environment: SITE_DIR (folder with records.csv, default "site"), OUT_DIR (where the site goes, default
// apps/public/dist), BASE_PATH, PUBLIC_SITE_URL (passed through to the build).
// image-sizes.json in the folder, when present, is merged into the size cache. IMAGE_SIZES=cache-only builds
// without fetching any image size (images not in the cache get no width/height and no generated IIIF manifest). about.md, news.md, display.yml and og-image.png (the link-preview image, see make-og-image.mjs) in the folder are used when present. PUBLIC_SITE_NAME, PUBLIC_AGENCY_NAME and
// PUBLIC_THEME are taken from site.yml unless already set.

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { readSiteConfig } from "../packages/core/src/index.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const siteDir = resolve(process.env.SITE_DIR || "site");
if (!existsSync(siteDir)) {
  console.error(`error: folder not found: ${siteDir} (set SITE_DIR)`);
  process.exit(1);
}
const dataDir = join(root, "apps", "public", "data-csv");

function run(cmd, args, env = {}) {
  const r = spawnSync(cmd, args, { cwd: root, stdio: "inherit", env: { ...process.env, ...env } });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

// A cache of image sizes kept beside the source (<SITE_DIR>/image-sizes.json) saves fetching them again on every build.
// It is merged (not only copied when absent), so a cache left from an earlier build never hides newer sizes.
const sizeCache = join(siteDir, "image-sizes.json");
const dataCache = join(dataDir, "image-sizes.json");
if (existsSync(sizeCache)) {
  mkdirSync(dataDir, { recursive: true });
  const old = existsSync(dataCache) ? JSON.parse(readFileSync(dataCache, "utf8")) : {};
  writeFileSync(dataCache, JSON.stringify({ ...old, ...JSON.parse(readFileSync(sizeCache, "utf8")) }, null, 1));
}

const fromCsv = [join(root, "scripts", "build-from-csv.mjs"), siteDir, "--out", dataDir];
if (process.env.IMAGE_SIZES === "cache-only") fromCsv.push("--offline");
run(process.execPath, fromCsv);

const env = { EXPORT_FILE: join(dataDir, "export.json") };
// A CSV-built site goes to a plain static host (GitHub Pages): no Workers Assets file limit.
if (!process.env.HOSTING) env.HOSTING = "static";
if (process.env.OUT_DIR) env.OUT_DIR = resolve(process.env.OUT_DIR);
const about = join(siteDir, "about.md");
const display = join(siteDir, "display.yml");
if (existsSync(about)) env.PUBLIC_ABOUT_FILE = about;
if (existsSync(join(siteDir, "news.md"))) env.PUBLIC_NEWS_FILE = join(siteDir, "news.md");
if (existsSync(display)) env.PUBLIC_DISPLAY_FILE = display;
const ogImage = join(siteDir, "og-image.png");
if (existsSync(ogImage)) env.PUBLIC_OG_IMAGE_FILE = ogImage;

const siteYml = join(siteDir, "site.yml");
if (existsSync(siteYml)) {
  const { site } = readSiteConfig(readFileSync(siteYml, "utf8"));
  if (!process.env.PUBLIC_SITE_NAME) env.PUBLIC_SITE_NAME = site.name;
  if (!process.env.PUBLIC_AGENCY_NAME) env.PUBLIC_AGENCY_NAME = site.agency;
  if (!process.env.PUBLIC_THEME) env.PUBLIC_THEME = site.theme;
}

run("npm", ["run", "build", "-w", "apps/public"], env);
