#!/usr/bin/env node
// Convert EAD (2002 or EAD3), EAC-CPF (2010 or 2.0) and MARCXML files into the CSV folder that build-from-csv.mjs reads.
//
// Usage:
//   node scripts/import-xml.mjs <file.xml>... --out DIR [--name TEXT] [--agency TEXT] [--language ja|en] [--force]
//
// The format is detected from the root element: <ead> (the EAD3 namespace or not), EAC-CPF (<eac-cpf>, or <eac> of the
// 2.0 namespace) or MARCXML (<collection> or <record>).
// Each EAD file becomes one top-level record with its components below it; each MARC record becomes one top-level record;
// each EAC-CPF description becomes one agent (a row of agents.csv: name, kind, dates, history, identifier).
// Written to DIR: records.csv, agents.csv, subjects.csv, files.csv (those that have rows), site.yml, import-report.txt.
// The result is checked with the same converter that builds the site; its errors are listed and make the exit status 1.
// What the importer could not carry over is listed, counted per element, on screen and in import-report.txt.
// The input is untrusted: no DTD or external entity is read, nothing is fetched.

import { readFileSync, writeFileSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { csvToExport, importXml, parseCsv, readSiteConfig, toTable } from "../packages/core/src/index.ts";
import { decodeXml, parseXml } from "./lib/xml.mjs";

const USAGE = "usage: import-xml.mjs <file.xml>... --out DIR [--name TEXT] [--agency TEXT] [--language ja|en] [--force]";

export function parseArgs(argv) {
  const files = [];
  const opt = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--force") opt.force = true;
    else if (["--out", "--name", "--agency", "--language"].includes(a)) {
      if (i + 1 >= argv.length) throw new Error(`${a} needs a value\n${USAGE}`);
      opt[a.slice(2)] = argv[++i];
    } else if (a.startsWith("--")) throw new Error(`unknown option ${a}\n${USAGE}`);
    else files.push(a);
  }
  if (!files.length || !opt.out) throw new Error(USAGE);
  if (opt.language && !["ja", "en"].includes(opt.language)) throw new Error("--language must be ja or en");
  return { files, ...opt };
}

/** Render the summary (also written to import-report.txt). */
export function formatReport(result, check) {
  const out = [];
  out.push(`Imported ${result.counts.records} records, ${result.counts.agents} agents, ${result.counts.subjects} subjects, ${result.counts.files} files from ${result.sources.length} file(s):`);
  for (const s of result.sources) out.push(`  ${s.name}: ${s.format}, ${s.agents === undefined ? `${s.records} records` : `${s.agents} agents`}`);
  if (result.warnings.length) out.push("", "Changed on the way:", ...result.warnings.map((w) => `  ${w}`));
  if (result.moved.length) out.push("", "Written into notes, with a label, because there is no column for it:", ...result.moved.map(([k, n]) => `  ${k}: ${n}`));
  if (result.dropped.length) out.push("", "Left out (not in the CSV), per element:", ...result.dropped.map(([k, n]) => `  ${k}: ${n}`));
  else out.push("", "Nothing was left out.");
  if (check) {
    out.push("", `Check with the site converter: ${check.errors.length} errors, ${check.warnings.length} warnings`);
    for (const e of check.errors.slice(0, 20)) out.push(`  error: ${e}`);
    for (const w of check.warnings.slice(0, 20)) out.push(`  warning: ${w}`);
  }
  return out.join("\n") + "\n";
}

export async function importXmlFiles(argv) {
  const args = parseArgs(argv);
  const docs = args.files.map((f) => {
    try {
      return { name: basename(f), root: parseXml(decodeXml(readFileSync(f))) };
    } catch (e) {
      throw new Error(`${f}: ${e.message}`);
    }
  });
  const result = importXml(docs, { name: args.name, agency: args.agency, language: args.language });

  const out = resolve(args.out);
  if (existsSync(join(out, "records.csv")) && !args.force) throw new Error(`${join(out, "records.csv")} exists; use --force to overwrite it`);
  mkdirSync(out, { recursive: true });
  // Remove files of an earlier run that this run does not write (a stale agents.csv would be read by the build).
  for (const n of ["agents.csv", "subjects.csv", "files.csv"]) if (!(n in result.files) && existsSync(join(out, n))) rmSync(join(out, n));
  for (const [name, text] of Object.entries(result.files)) writeFileSync(join(out, name), name.endsWith(".csv") ? "﻿" + text : text);

  // The same check as the site build.
  const t = (n) => (result.files[n] ? toTable(n, parseCsv(result.files[n])) : null);
  const { site, errors: siteErrors } = readSiteConfig(result.files["site.yml"]);
  const conv = csvToExport({ records: t("records.csv"), agents: t("agents.csv"), subjects: t("subjects.csv"), files: t("files.csv"), site });
  const check = { errors: [...siteErrors, ...conv.errors], warnings: conv.warnings };
  if (!result.counts.records && !result.counts.agents) check.errors.push("no records or agents were found in the input");
  const report = formatReport(result, check);
  writeFileSync(join(out, "import-report.txt"), report);
  console.log(report + `Written to ${out}`);
  return { ok: check.errors.length === 0, result, check, out };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  importXmlFiles(process.argv.slice(2)).then(
    (r) => process.exit(r.ok ? 0 : 1),
    (e) => {
      console.error(e.message);
      process.exit(1);
    },
  );
}
