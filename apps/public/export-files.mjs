// Puts into the built site only the files its export.json names. public/files and the folders beside export.json
// are shared by every site built from this checkout, so copying them whole would publish one site's images in another.
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";

// `name` inside `dir`, or null when it would leave it.
function inside(dir, name) {
  const path = resolve(dir, name);
  return path.startsWith(resolve(dir) + sep) ? path : null;
}

/**
 * Rebuild <out>/files and <out>/download from the names in the export (digital object keys and `download`).
 * A file is taken from the first of `filesDirs` that has it. Returns the number copied and the named files not found.
 */
export function copyExportFiles({ out, exportDir, filesDirs, keys = [], download = {} }) {
  // Astro has already copied public/files whole: start again from nothing.
  for (const name of ["files", "download"]) rmSync(join(out, name), { recursive: true, force: true });
  const missing = [];
  let copied = 0;
  const copy = (dirs, name, toDir) => {
    const to = inside(toDir, name);
    const from = to && dirs.map((d) => inside(d, name)).find((p) => p && existsSync(p));
    if (!from) return void missing.push(name);
    mkdirSync(dirname(to), { recursive: true });
    cpSync(from, to);
    copied++;
  };
  for (const key of new Set(keys)) copy(filesDirs, key, join(out, "files"));
  // Paths are relative to export.json, e.g. "download/records.csv".
  for (const path of new Set(Object.values(download))) {
    copy([join(exportDir, "download")], relative("download", path), join(out, "download"));
  }
  return { copied, missing };
}
