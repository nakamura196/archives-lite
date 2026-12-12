// Optional display config, read at build time from the file named by PUBLIC_DISPLAY_FILE.
// Lets a site owner change the record fields, the header menu and the accent colours without touching code.
// Without the file every export below equals what the templates used before, so output is unchanged.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { lang, theme, ui } from "./site.ts";
import { aboutFile } from "../components/AboutFile.ts";
import { loadRepository } from "./repository.ts";
import { hasCoordinates } from "./map.ts";
import { agents, subjects } from "./data.ts";

export type FieldName =
  | "identifier" | "date_expression" | "extent" | "creator_note" | "custodial_history"
  | "scope_content" | "arrangement" | "access_conditions" | "reproduction_conditions" | "notes"
  // Optional ISAD(G) elements of CSV-built sites; shown only when the record has a value.
  | "admin_history" | "acquisition_source" | "appraisal" | "accruals" | "language" | "language_note"
  | "physical_characteristics" | "finding_aids" | "originals_location" | "copies_location" | "related_materials"
  | "publication_note" | "place" | "archivist_note" | "rules_conventions" | "description_dates"
  // Optional notes with no ISAD(G) number, and the public container field (location and barcode never reach the page unless site.yml publishes them).
  | "abstract" | "dimensions" | "physical_facet" | "material_specifics" | "legal_status" | "preferred_citation"
  | "separated_material" | "file_plan" | "bibliography" | "index" | "container" | "container_barcode" | "location";

/**
 * Order of the record fields (ISAD(G) order). The fields after the first ten are empty in a D1 export,
 * and empty fields are not shown, so a page without them looks as before.
 */
export const DEFAULT_FIELDS: readonly FieldName[] = [
  "identifier", "date_expression", "extent", "dimensions", "physical_facet", "container", "container_barcode", "location",
  "creator_note", "admin_history", "custodial_history", "acquisition_source",
  "abstract", "scope_content", "appraisal", "accruals", "arrangement", "access_conditions", "reproduction_conditions", "legal_status",
  "preferred_citation", "language", "language_note", "physical_characteristics", "material_specifics", "finding_aids", "file_plan",
  "originals_location", "copies_location", "separated_material", "related_materials", "publication_note", "bibliography", "index", "place",
  "notes", "archivist_note", "rules_conventions", "description_dates",
];

/** Fields that hold a list (one entry per line); the page shows them as a list (components/NoteList.astro). */
export const LIST_FIELD_NAMES: ReadonlySet<string> = new Set(["bibliography", "index"]);

const languageNames = new Intl.DisplayNames([lang === "ja" ? "ja" : "en"], { type: "language", fallback: "code" });
/** A field's value as shown: language codes become names (jpn -> 日本語); other fields as stored. */
export function fieldText(name: string, value: unknown): string {
  if (name === "language" && typeof value === "string") {
    return value.split(";").map((c) => c.trim()).filter(Boolean).map((c) => {
      try {
        return languageNames.of(c) ?? c;
      } catch {
        return c;
      }
    }).join(lang === "ja" ? "、" : ", ");
  }
  if ((name === "container" || name === "container_barcode") && typeof value === "string") {
    return value.split(";").map((c) => c.trim()).filter(Boolean).join(lang === "ja" ? "、" : "; ");
  }
  return value == null ? "" : String(value);
}

interface Labels { ja?: string; en?: string }
export interface NavItem { path: string; label: string }

/** Built-in menu entries; the three at the end are off unless the file lists them. */
const NAV_BUILTIN: Record<string, { ja: string; en: string }> = {
  "/collections/": { ja: ui.collections, en: "Collections" },
  "/agents/": { ja: ui.agents, en: "People and organizations" },
  "/subjects/": { ja: ui.subjects, en: "Subjects" },
  "/data/": { ja: "データ", en: "Data" },
  "/about/": { ja: "このサイトについて", en: "About" },
  "/repository/": { ja: "利用案内", en: "Visit" },
  "/timeline/": { ja: "年表", en: "Timeline" },
  "/map/": { ja: "地図", en: "Map" },
};
/** True when the About page is built (PUBLIC_ABOUT_FILE points at an existing file). */
const hasAbout = aboutFile() !== null;
const hasRepository = loadRepository() !== null;
const NAV_DEFAULT = [
  ...(theme === "aspace" ? ["/collections/", "/subjects/", "/agents/"] : ["/collections/", "/agents/", "/subjects/"]),
  "/timeline/",
  ...(hasCoordinates ? ["/map/"] : []),
  "/data/",
  ...(hasRepository ? ["/repository/"] : []),
  ...(hasAbout ? ["/about/"] : []),
];

type Item = Record<string, string>;
interface Raw { fields?: Item[]; nav?: Item[]; columns?: Item[]; colors: Record<string, string>; child_list?: string }

function scalar(raw: string): string {
  const s = raw.trim();
  if (s.length >= 2 && s.startsWith('"') && s.endsWith('"')) return s.slice(1, -1).replace(/\\(["\\])/g, "$1");
  if (s.length >= 2 && s.startsWith("'") && s.endsWith("'")) return s.slice(1, -1).replace(/''/g, "'");
  return s.replace(/\s+#.*$/, "");
}

/**
 * Minimal parser for this file only (parseSimpleYaml cannot read lists of "key: value" items):
 *   fields: / nav:  a list whose items are a bare name ("- extent") or a block ("- field: extent" + indented "ja: ...")
 *   colors:         indented "key: value" lines
 *   child_list:     a scalar on the same line (cards, table, auto)
 *   child_columns:  a list of bare names, like fields
 */
export function parseDisplay(text: string, where = "display.yml"): Raw {
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const out: Raw = { colors: {} };
  let section: "fields" | "nav" | "columns" | "colors" | null = null;
  let cur: Item | null = null;
  text.split(/\r?\n/).forEach((line, n) => {
    const at = `${where} line ${n + 1}`;
    if (/^\s*(#.*)?$/.test(line) || line === "---") return;
    if (line.includes("\t")) throw new Error(`${at}: use spaces, not tabs`);
    const indent = line.match(/^ */)![0].length;
    const body = line.slice(indent);
    if (indent === 0) {
      const sc = body.match(/^child_list:\s+(.+)$/);
      if (sc) {
        out.child_list = scalar(sc[1]);
        section = null;
        cur = null;
        return;
      }
      const m = body.match(/^(fields|nav|child_columns|colors):\s*(#.*)?$/);
      if (!m) throw new Error(`${at}: expected "fields:", "nav:", "child_list:", "child_columns:" or "colors:"`);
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

const file = process.env.PUBLIC_DISPLAY_FILE;
const cfg: Raw | null = file ? parseDisplay(readFileSync(resolve(file), "utf8"), file) : null;

const pick = (l: Labels): string | undefined => (lang === "ja" ? l.ja : l.en) ?? undefined;

export interface FieldSpec { name: FieldName; label?: string }
/** Fields of the record page, in order. `label` is set only where the file overrides it. */
export const displayFields: FieldSpec[] = cfg?.fields
  ? cfg.fields.map((it) => {
      const name = it.field as FieldName;
      if (!DEFAULT_FIELDS.includes(name)) {
        throw new Error(`${file}: unknown field "${name}" (known: ${DEFAULT_FIELDS.join(", ")})`);
      }
      return { name, label: pick(it) };
    })
  : DEFAULT_FIELDS.map((name) => ({ name }));

/**
 * How a record page lists its children: "cards" (default, every field of every child), "table" (one row per child,
 * the full description folds open under the title) or "auto" (table when no child on the page has children of its own).
 * A table suits long flat lists, such as catalogues kept as spreadsheets.
 */
export type ChildList = "cards" | "table" | "auto";
export const childList: ChildList = (() => {
  const v = cfg?.child_list ?? "cards";
  if (v !== "cards" && v !== "table" && v !== "auto") throw new Error(`${file}: child_list must be cards, table or auto (got "${v}")`);
  return v;
})();

/** Table columns: record fields plus "title" (always shown, first if not listed), "level" and "creator" (linked creators). */
export type ColumnName = FieldName | "title" | "level" | "creator";
export interface ColumnSpec { name: ColumnName; label?: string }
const COLUMN_EXTRA = ["title", "level", "creator"];
export const DEFAULT_COLUMNS: readonly ColumnName[] = ["identifier", "title", "date_expression", "extent", "creator"];
export const childColumns: ColumnSpec[] = (() => {
  const cols: ColumnSpec[] = cfg?.columns
    ? cfg.columns.map((it) => {
        const name = it.field as ColumnName;
        if (!DEFAULT_FIELDS.includes(name as FieldName) && !COLUMN_EXTRA.includes(name)) {
          throw new Error(`${file}: unknown child column "${name}" (known: ${[...COLUMN_EXTRA, ...DEFAULT_FIELDS].join(", ")})`);
        }
        return { name, label: pick(it) };
      })
    : DEFAULT_COLUMNS.map((name) => ({ name }));
  return cols.some((c) => c.name === "title") ? cols : [{ name: "title" }, ...cols];
})();

/** Header menu entries, in order. */
export const navItems: NavItem[] = (cfg?.nav ?? NAV_DEFAULT.map((path) => ({ path })))
  .filter((it) => (it.path !== "/about/" || hasAbout) && (it.path !== "/repository/" || hasRepository) && (it.path !== "/map/" || hasCoordinates)) // pages not built
  .filter((it) => (it.path !== "/agents/" || agents.length > 0) && (it.path !== "/subjects/" || subjects.length > 0)) // empty indexes
  .map((it) => {
  const b = NAV_BUILTIN[it.path];
  const custom = pick(it);
  if (!b && !custom) throw new Error(`${file}: nav entry "${it.path}" needs ja/en labels (it is not a built-in path)`);
  return { path: it.path, label: custom ?? (lang === "ja" ? b.ja : b.en) };
});

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
/** CSS rule for the colour overrides ("" when none). Specificity beats the theme's own :root / [data-theme] rules. */
export const colorCss: string = (() => {
  const c = cfg?.colors ?? {};
  for (const [k, v] of Object.entries(c)) {
    if (k !== "accent" && k !== "accent_hover") throw new Error(`${file}: unknown colour "${k}" (use accent, accent_hover)`);
    if (!HEX.test(v)) throw new Error(`${file}: colour "${k}" must be #rgb or #rrggbb, got "${v}"`);
  }
  const vars: string[] = [];
  // accent = link and button colour; accent_hover = its hover state.
  if (theme === "aspace") {
    if (c.accent) {
      const a = c.accent, tint = (p: number) => `color-mix(in srgb,${a} ${p}%,#fff)`;
      vars.push(`--c-accent-dark:${a}`, `--c-accent-fill:${a}`, `--c-accent-soft:${tint(7)}`, `--c-accent-line:${tint(22)}`, `--c-accent-light:${tint(70)}`);
    }
    if (c.accent_hover) vars.push(`--c-accent:${c.accent_hover}`, `--c-accent-fill-hover:${c.accent_hover}`);
  } else {
    if (c.accent) {
      // Derive the whole palette from the accent, so the title band and the pale panels do not stay
      // in the theme's blue while buttons and links turn another colour.
      const a = c.accent, tint = (p: number) => `color-mix(in srgb,${a} ${p}%,#fff)`;
      vars.push(
        `--ds-primary:${a}`, `--ds-title-band:${a}`, `--ds-blue-700:${a}`, `--ds-blue-900:${a}`,
        `--ds-blue-50:${tint(7)}`, `--ds-band:${tint(7)}`, `--ds-surface:${tint(3)}`,
        `--ds-blue-100:${tint(22)}`, `--ds-border:${tint(22)}`,
        `--ds-blue-500:${tint(70)}`, `--ds-ring:${tint(70)}`, `--ds-blue-600:${tint(85)}`,
        `--ds-blue-800:color-mix(in srgb,${a} 80%,#000)`,
      );
    }
    if (c.accent_hover) vars.push(`--ds-primary-hover:${c.accent_hover}`);
  }
  return vars.length ? `html:root{${vars.join(";")}}` : "";
})();
