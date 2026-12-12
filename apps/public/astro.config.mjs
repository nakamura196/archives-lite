// Static public site. Every page is plain HTML; only the search page loads a small script.
import { defineConfig } from "astro/config";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { oversizedFiles } from "./asset-size.mjs";
import { copyExportFiles } from "./export-files.mjs";
import { exportDir, readExportMeta } from "./export-meta.mjs";

// Site settings of a CSV build travel in export.json (`site`, from site.yml); env vars override them.
const exported = readExportMeta().site;

// Sub-path hosting (GitHub Pages project sites): BASE_PATH=/<repo>/ or site.base; default is the site root.
const base = "/" + (process.env.BASE_PATH ?? (exported?.base || "/")).replace(/^\/+|\/+$/g, "");
const baseWithSlash = base === "/" ? "/" : base + "/";

// The files named in export.json: CSV builds keep them beside it (files/..., download/*.csv), D1 exports in public/files.
// Only those go into the site; see export-files.mjs.
const copyNamedFiles = {
  name: "copy-export-files",
  hooks: {
    "astro:build:done": ({ dir, logger }) => {
      const { fileKeys, download } = readExportMeta();
      const { missing } = copyExportFiles({
        out: fileURLToPath(dir),
        exportDir,
        filesDirs: [
          process.env.FILES_DIR ? join(process.cwd(), process.env.FILES_DIR) : join(exportDir, "files"),
          fileURLToPath(new URL("./public/files", import.meta.url)),
        ],
        keys: fileKeys,
        download,
      });
      if (missing.length) logger.warn(`${missing.length} file(s) named in export.json were not found:\n` + missing.map((m) => `  ${m}`).join("\n"));
    },
  },
};

// Runs after copyNamedFiles, so the copied files are checked too. A warning only: the site itself is complete.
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
  integrations: [copyNamedFiles, checkAssetSize],
  base: baseWithSlash,
  // Used for the permanent URL in the Cite block of record pages.
  site: process.env.PUBLIC_SITE_URL ?? (exported?.url || "https://example.org"),
  output: "static",
  outDir: process.env.OUT_DIR ?? "./dist",
  trailingSlash: "always",
  build: { format: "directory" },
  devToolbar: { enabled: false },
});
