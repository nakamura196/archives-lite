#!/usr/bin/env node
// Build the sample sites and run scripts/check-layout.mjs on each.
//
// Usage: node scripts/check-layout-samples.mjs [--out DIR] [--skip-build] [--only naj,fixture]
//   (npm run check:layout:samples -- --out DIR)
//
// Builds (each into OUT/<name>/dist, report in OUT/<name>/report):
// The theme is set explicitly (PUBLIC_THEME), since export.json may carry an older site.yml theme.
//   naj           NAJ sample (apps/public/data-csv), theme aspace (the default), under BASE_PATH=/archives-lite/
//   naj-accent    the same with a display.yml that sets colors.accent "#8a2d1f" (custom accent)
//   naj-ldas      the same accent with PUBLIC_THEME=ldas (the optional LDAS theme)
//   fixture       samples/fixture converted with build-from-csv.mjs, no display.yml, theme aspace, base /
// Exits 1 if any check fails. Default OUT is <tmpdir>/archives-lite-layout.

import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const pub = join(root, "apps", "public");
const { values: opt } = parseArgs({
  options: {
    out: { type: "string", default: join(tmpdir(), "archives-lite-layout") },
    "skip-build": { type: "boolean", default: false },
    only: { type: "string" },
  },
});
const out = resolve(opt.out);
mkdirSync(out, { recursive: true });

const accentYml = join(out, "display-accent.yml");
writeFileSync(accentYml, 'colors:\n  accent: "#8a2d1f"\n  accent_hover: "#b5432f"\n');
const najEnv = {
  BASE_PATH: "/archives-lite/", PUBLIC_SITE_URL: "https://example-owner.github.io", HOSTING: "static",
  EXPORT_FILE: join(pub, "data-csv", "export.json"), PUBLIC_ABOUT_FILE: join(root, "site", "about.md"),
  PUBLIC_DISPLAY_FILE: join(root, "site", "display.yml"), PUBLIC_THEME: "aspace",
};
const sites = [
  { name: "naj", base: "/archives-lite/", env: najEnv },
  { name: "naj-accent", base: "/archives-lite/", env: { ...najEnv, PUBLIC_DISPLAY_FILE: accentYml } },
  { name: "naj-ldas", base: "/archives-lite/", env: { ...najEnv, PUBLIC_DISPLAY_FILE: accentYml, PUBLIC_THEME: "ldas" } },
  { name: "fixture", base: "/", convert: join(root, "samples", "fixture"), env: { HOSTING: "static", PUBLIC_THEME: "aspace" } },
].filter((s) => !opt.only || opt.only.split(",").includes(s.name));

function run(cmd, args, cwd, env = {}) {
  const r = spawnSync(cmd, args, { cwd, stdio: "inherit", env: { ...process.env, ...env } });
  return r.status ?? 1;
}

let failed = 0;
for (const s of sites) {
  const dir = join(out, s.name);
  const dist = join(dir, "dist");
  if (!opt["skip-build"]) {
    const env = { ...s.env, OUT_DIR: dist };
    if (s.convert) {
      const data = join(dir, "data");
      if (run(process.execPath, [join(root, "scripts", "build-from-csv.mjs"), s.convert, "--out", data], root)) process.exit(1);
      env.EXPORT_FILE = join(data, "export.json");
    }
    console.log(`\n== build ${s.name}`);
    // One retry: astro's .astro/.prerender cache is shared by builds running at the same time.
    if (run("npx", ["astro", "build"], pub, env) && run("npx", ["astro", "build"], pub, env)) {
      console.error(`build failed: ${s.name}`);
      process.exit(1);
    }
  }
  console.log(`\n== check ${s.name}`);
  if (run(process.execPath, [join(root, "scripts", "check-layout.mjs"), "--dist", dist, "--base", s.base, "--out", join(dir, "report")], root)) failed++;
}
console.log(`\n${failed ? `${failed} site(s) with problems` : "all sites clean"}; reports under ${out}/<site>/report/index.html`);
process.exit(failed ? 1 : 0);
