// Resolves the Markdown file of the About page (env PUBLIC_ABOUT_FILE). Kept out of the page file
// because getStaticPaths is hoisted and cannot see helpers declared in the page.
import { existsSync } from "node:fs";
import { isAbsolute, resolve } from "node:path";

/** Absolute path of the About file, or null when the env is unset or the file is missing. */
export function aboutFile(): string | null {
  const f = (process.env.PUBLIC_ABOUT_FILE ?? "").trim();
  if (!f) return null;
  // Relative paths: from the repo root (two levels above apps/public, where the build runs), else from cwd.
  const candidates = isAbsolute(f) ? [f] : [resolve(process.cwd(), "../..", f), resolve(process.cwd(), f)];
  const p = candidates.find((c) => existsSync(c));
  if (p) return p;
  console.warn(`[archives-lite] PUBLIC_ABOUT_FILE not found: ${f}; no About page`);
  return null;
}
