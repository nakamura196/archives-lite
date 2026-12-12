// Resolves the Markdown files of the About and News pages (env PUBLIC_ABOUT_FILE, PUBLIC_NEWS_FILE). Kept out of the page file
// because getStaticPaths is hoisted and cannot see helpers declared in the page.
import { existsSync } from "node:fs";
import { isAbsolute, resolve } from "node:path";

/** Absolute path of the file an env variable names, or null when it is unset or the file is missing. */
function envFile(name: string, page: string): string | null {
  const f = (process.env[name] ?? "").trim();
  if (!f) return null;
  // Relative paths: from the repo root (two levels above apps/public, where the build runs), else from cwd.
  const candidates = isAbsolute(f) ? [f] : [resolve(process.cwd(), "../..", f), resolve(process.cwd(), f)];
  const p = candidates.find((c) => existsSync(c));
  if (p) return p;
  console.warn(`[archives-lite] ${name} not found: ${f}; no ${page} page`);
  return null;
}

export const aboutFile = () => envFile("PUBLIC_ABOUT_FILE", "About");
export const newsFile = () => envFile("PUBLIC_NEWS_FILE", "News");
