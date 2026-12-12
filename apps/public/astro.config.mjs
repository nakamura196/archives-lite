// Static public site. Every page is plain HTML; only the search page loads a small script.
import { defineConfig } from "astro/config";
import { cpSync, existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { oversizedFiles } from "./asset-size.mjs";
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

// Runs after copyExportCompanions, so the copied files are checked too. A warning only: the site itself is complete.
const checkAssetSize = {
  name: "check-asset-size",
  hooks: {
    "astro:build:done": ({ dir, logger }) => {
      if ((process.env.HOSTING ?? "cloudflare") !== "cloudflare") return;
      const big = oversizedFiles(fileURLToPath(dir));
      if (!big.length) return;
      logger.warn(
        `${big.length} file(s) over 25 MiB: Cloudflare Workers will refuse this deployment.\n` +
        big.map((f) => `  ${f.path}  ${(f.bytes / 1024 / 1024).toFixed(2)} MiB`).join("\n") +
        "\n  Split the collection, or use another host (HOSTING=static turns this check off).",
      );
    },
  },
};

export default defineConfig({
  integrations: [copyExportCompanions, checkAssetSize],
  base: baseWithSlash,
  // Used for the permanent URL in the Cite block of record pages.
  site: process.env.PUBLIC_SITE_URL ?? (exported?.url || "https://example.org"),
  output: "static",
  outDir: process.env.OUT_DIR ?? "./dist",
  trailingSlash: "always",
  build: { format: "directory" },
  devToolbar: { enabled: false },
});
