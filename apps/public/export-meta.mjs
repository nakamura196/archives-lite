// Reads what the build needs from export.json before Astro starts: the `site` block and where the
// CSV-build companions (download/, files/) sit. Shared by astro.config.mjs and src/lib/site.ts.
// Paths follow the same rule as src/lib/data.ts: EXPORT_FILE, resolved from the working directory.
import { readFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";

export const exportPath = resolve(process.cwd(), process.env.EXPORT_FILE ?? "data/export.json");
export const exportDir = dirname(exportPath);

/** `site` and `download` of export.json (CSV builds only) and the keys of its stored files; {} when the file is missing. */
export function readExportMeta() {
  if (!existsSync(exportPath)) return {};
  try {
    const j = JSON.parse(readFileSync(exportPath, "utf8"));
    return {
      site: j.site ?? undefined,
      download: j.download ?? undefined,
      fileKeys: (j.digitalObjects ?? []).map((d) => d.r2_key).filter(Boolean),
    };
  } catch {
    return {};
  }
}
