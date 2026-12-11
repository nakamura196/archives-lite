// Reads the repository page's YAML (env PUBLIC_REPOSITORY_FILE). Kept out of the page file because
// getStaticPaths is hoisted and cannot see helpers declared in the page.
import { existsSync, readFileSync } from "node:fs";
import { isAbsolute, resolve } from "node:path";
import { parseSimpleYaml } from "@archives-lite/core";

const KEYS = ["name", "agency", "address", "email", "phone", "hours", "access", "reproduction", "website"] as const;
export function loadRepository(): Record<string, string> | null {
  const f = (process.env.PUBLIC_REPOSITORY_FILE ?? "").trim();
  if (!f) return null;
  const p = (isAbsolute(f) ? [f] : [resolve(process.cwd(), "../..", f), resolve(process.cwd(), f)]).find((c) => existsSync(c));
  if (!p) { console.warn(`[archives-lite] PUBLIC_REPOSITORY_FILE not found: ${f}; no repository page`); return null; }
  const y = parseSimpleYaml(readFileSync(p, "utf8"));
  const out: Record<string, string> = {};
  for (const k of Object.keys(y)) if (!(KEYS as readonly string[]).includes(k)) throw new Error(`${f}: unknown key "${k}" (known: ${KEYS.join(", ")})`);
  for (const k of KEYS) if (typeof y[k] === "string" && (y[k] as string).trim()) out[k] = (y[k] as string).trim();
  return Object.keys(out).length ? out : null;
}
