// Reads the display config file (PUBLIC_DISPLAY_FILE). Kept apart from display.ts, which needs the site's data,
// so that paging.ts (imported by data.ts) can read child_page_size without an import cycle.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

type Item = Record<string, string>;
/** Scalar keys written on one line ("child_list: table"). */
const SCALARS = ["child_list", "child_page_size"] as const;
export interface Raw {
  fields?: Item[]; nav?: Item[]; links?: Item[]; columns?: Item[]; colors: Record<string, string>;
  child_list?: string; child_page_size?: string;
}

function scalar(raw: string): string {
  const s = raw.trim();
  if (s.length >= 2 && s.startsWith('"') && s.endsWith('"')) return s.slice(1, -1).replace(/\\(["\\])/g, "$1");
  if (s.length >= 2 && s.startsWith("'") && s.endsWith("'")) return s.slice(1, -1).replace(/''/g, "'");
  return s.replace(/\s+#.*$/, "");
}

/**
 * Minimal parser for this file only (parseSimpleYaml cannot read lists of "key: value" items):
 *   fields: / nav:  a list whose items are a bare name ("- extent") or a block ("- field: extent" + indented "ja: ...")
 *   links:          a list of blocks ("- url: https://..." + indented "ja: ...")
 *   colors:         indented "key: value" lines
 *   child_list:, child_page_size:  a scalar on the same line
 *   child_columns:  a list of bare names, like fields
 */
export function parseDisplay(text: string, where = "display.yml"): Raw {
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const out: Raw = { colors: {} };
  let section: "fields" | "nav" | "links" | "columns" | "colors" | null = null;
  let cur: Item | null = null;
  text.split(/\r?\n/).forEach((line, n) => {
    const at = `${where} line ${n + 1}`;
    if (/^\s*(#.*)?$/.test(line) || line === "---") return;
    if (line.includes("\t")) throw new Error(`${at}: use spaces, not tabs`);
    const indent = line.match(/^ */)![0].length;
    const body = line.slice(indent);
    if (indent === 0) {
      const sc = body.match(/^([a-z_]+):\s+(.+)$/);
      if (sc && (SCALARS as readonly string[]).includes(sc[1])) {
        out[sc[1] as (typeof SCALARS)[number]] = scalar(sc[2]);
        section = null;
        cur = null;
        return;
      }
      const m = body.match(/^(fields|nav|links|child_columns|colors):\s*(#.*)?$/);
      if (!m) throw new Error(`${at}: expected "fields:", "nav:", "links:", "colors:", "child_list:", "child_columns:" or "child_page_size:"`);
      section = (m[1] === "child_columns" ? "columns" : m[1]) as typeof section;
      cur = null;
      if (section !== "colors") out[section!] = [];
      return;
    }
    if (!section) throw new Error(`${at}: indented line without a section above it`);
    const kv = (s: string) => {
      const m = s.match(/^([A-Za-z0-9_]+):\s+(.*)$/);
      if (!m) throw new Error(`${at}: expected "key: value"`);
      return [m[1], scalar(m[2])] as const;
    };
    if (section === "colors") {
      const [k, v] = kv(body);
      out.colors[k] = v;
      return;
    }
    const list = out[section]!;
    if (body.startsWith("- ")) {
      const rest = body.slice(2).trim();
      if (/^[A-Za-z0-9_/-]+$/.test(rest)) {
        // A bare name; in nav it is a built-in path.
        cur = { [section === "nav" ? "path" : "field"]: rest };
      } else {
        const [k, v] = kv(rest);
        cur = { [k]: v };
      }
      list.push(cur);
    } else {
      if (!cur) throw new Error(`${at}: a "key: value" line needs a "- " item above it`);
      const [k, v] = kv(body);
      cur[k] = v;
    }
  });
  return out;
}

export const displayFile = process.env.PUBLIC_DISPLAY_FILE;
/** The parsed file, or null without PUBLIC_DISPLAY_FILE. */
export const displayConfig: Raw | null = displayFile ? parseDisplay(readFileSync(resolve(displayFile), "utf8"), displayFile) : null;

