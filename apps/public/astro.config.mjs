// Static public site. Every page is plain HTML; only the search page loads a small script.
import { defineConfig } from "astro/config";
import { cpSync, existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { exportDir, readExportMeta } from "./export-meta.mjs";

// Site settings of a CSV build travel in export.json (`site`, from site.yml); env vars override them.
const exported = readExportMeta().site;

// Sub-path hosting (GitHub Pages project sites): BASE_PATH=/<repo>/ or site.base; default is the site root.
const base = "/" + (process.env.BASE_PATH ?? (exported?.base || "/")).replace(/^\/+|\/+$/g, "");
const baseWithSlash = base === "/" ? "/" : base + "/";

// Files that sit beside export.json in a CSV build (download/*.csv, files/...) are copied into the
// built site, so nothing is written into apps/public/public/ and the D1 export cannot delete them.
const copyExportCompanions = {
  name: "copy-export-companions",
  hooks: {
    "astro:build:done": ({ dir }) => {
      const out = fileURLToPath(dir);
      const filesDir = process.env.FILES_DIR ? join(process.cwd(), process.env.FILES_DIR) : join(exportDir, "files");
      for (const name of ["download", "files"]) {
        const from = name === "files" ? filesDir : join(exportDir, name);
        if (existsSync(from)) cpSync(from, join(out, name), { recursive: true });
      }
    },
  },
};

export default defineConfig({
  integrations: [copyExportCompanions],
  base: baseWithSlash,
  // Used for the permanent URL in the Cite block of record pages.
  site: process.env.PUBLIC_SITE_URL ?? (exported?.url || "https://example.org"),
  output: "static",
  outDir: process.env.OUT_DIR ?? "./dist",
  trailingSlash: "always",
  build: { format: "directory" },
  devToolbar: { enabled: false },
});
