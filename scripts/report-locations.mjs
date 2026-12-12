#!/usr/bin/env node
// Shelf report for staff: which containers are on each shelf, used and free space, containers without a location,
// location codes missing from locations.csv, containers with two locations.
//
//   npm run report:locations -- <data folder> [--out DIR] [--lang en|ja]
//
// <data folder> holds records.csv (or records.xlsx), and optionally locations.csv and container_sizes.csv
// (sheets named locations / container_sizes in an .xlsx). Writes shelf-report.html, shelf-report-shelves.csv and
// shelf-report-containers.csv into DIR (default ./locations-report, ignored by git). Shelf locations are
// security-sensitive: the site build never writes this report, and this tool refuses an --out inside apps/public.
// Exit status 1 on errors in the input files; findings in the report do not change it.

import { readFileSync, writeFileSync, existsSync, mkdirSync, statSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { buildShelfReport, containersCsv, decodeText, parseCsv, readSiteConfig, reportHtml, shelvesCsv, toTable } from "../packages/core/src/index.ts";
import { readXlsx } from "./lib/xlsx.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

export function reportLocations(argv) {
  const opt = (n) => (argv.includes(n) ? argv[argv.indexOf(n) + 1] : null);
  const source = argv.find((a, i) => !a.startsWith("--") && !(i > 0 && argv[i - 1].startsWith("--")));
  if (!source) throw new Error("usage: report-locations.mjs <data folder> [--out DIR] [--lang en|ja]");
  const dir = resolve(source);
  if (!existsSync(dir) || !statSync(dir).isDirectory()) throw new Error(`${dir} is not a folder`);
  const out = resolve(opt("--out") ?? "locations-report");
  if (`${out}${sep}`.startsWith(join(root, "apps", "public") + sep)) throw new Error(`--out ${out} is inside apps/public (the site): the report holds shelf locations; choose another folder`);

  const csv = (name) => {
    const p = join(dir, name);
    return existsSync(p) ? toTable(name, parseCsv(decodeText(readFileSync(p)).text)) : null;
  };
  let sheets = null;
  const sheet = (base) => {
    if (!sheets) sheets = existsSync(join(dir, "records.xlsx")) ? readXlsx(readFileSync(join(dir, "records.xlsx"))) : [];
    const s = sheets.find((x) => x.name.trim().toLowerCase() === base) ?? (base === "records" ? sheets[0] : null);
    return s ? toTable(`records.xlsx sheet "${s.name}"`, s.rows) : null;
  };
  const records = csv("records.csv") ?? sheet("records");
  if (!records) throw new Error(`no records.csv or records.xlsx in ${dir}`);
  const locations = csv("locations.csv") ?? sheet("locations");
  const containerSizes = csv("container_sizes.csv") ?? sheet("container_sizes");

  const siteYml = join(dir, "site.yml");
  const lang = opt("--lang") ?? (existsSync(siteYml) ? readSiteConfig(readFileSync(siteYml, "utf8")).site.language : "en");
  const report = buildShelfReport({ records, locations, containerSizes });
  if (report.errors.length) return { ok: false, report, files: [] };

  mkdirSync(out, { recursive: true });
  const files = [
    ["shelf-report.html", reportHtml(report, lang === "ja" ? "ja" : "en", new Date().toISOString().slice(0, 10))],
    ["shelf-report-shelves.csv", "﻿" + shelvesCsv(report)],
    ["shelf-report-containers.csv", "﻿" + containersCsv(report)],
  ].map(([name, text]) => (writeFileSync(join(out, name), text), join(out, name)));
  return { ok: true, report, files };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const { ok, report, files } = reportLocations(process.argv.slice(2));
    if (!ok) {
      for (const e of report.errors) console.error(`error: ${e}`);
      process.exit(1);
    }
    const r = report;
    console.log(`${r.containers} containers; ${r.shelves.length} shelves; ${r.noLocation.length} without a location; ${r.unknownCodes.length} unknown location codes; ${r.conflicts.length} with two locations; ${r.unknownTypes.length} container types of unknown width`);
    for (const f of files) console.log(`wrote ${f}`);
    console.log("These files list shelf locations: keep them out of the public site and out of git.");
  } catch (e) {
    console.error(`error: ${e.message}`);
    process.exit(1);
  }
}
