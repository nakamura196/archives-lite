// Cloudflare Workers Assets refuses a deployment that holds a file over 25 MiB. A very large collection can
// pass that in one file (EAD3, JSON, RiC-O), so the build names such files before the upload fails.
import { readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

export const MAX_ASSET_BYTES = 25 * 1024 * 1024;

/** Files under dir larger than max, largest first, with paths relative to dir. */
export function oversizedFiles(dir, max = MAX_ASSET_BYTES) {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => {
      const path = join(e.parentPath, e.name);
      return { path: relative(dir, path).split(sep).join("/"), bytes: statSync(path).size };
    })
    .filter((f) => f.bytes > max)
    .sort((a, b) => b.bytes - a.bytes);
}
