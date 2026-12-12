// site.yml: the site settings of a CSV-built site. Only a small subset of YAML is read
// (no dependency): "key: value" lines, "#" comments, quoted strings, and one level of nesting
// (an indented block under "key:", holding "key: value" pairs or "- item" lists).
// Anything else is reported as an error with its line number.

import type { Lang } from "../labels.ts";

export type YamlValue = string | YamlValue[] | { [k: string]: YamlValue };

function scalar(raw: string): string {
  const s = raw.trim();
  if ((s.startsWith('"') && s.endsWith('"') && s.length >= 2)) {
    return s.slice(1, -1).replace(/\\(["\\nt])/g, (_, c) => (c === "n" ? "\n" : c === "t" ? "\t" : c));
  }
  if (s.startsWith("'") && s.endsWith("'") && s.length >= 2) return s.slice(1, -1).replace(/''/g, "'");
  // A comment after a value needs a space before "#" (as in YAML).
  return s.replace(/\s+#.*$/, "");
}

/** Parse the YAML subset. Throws an Error naming the line for what it cannot read. */
export function parseSimpleYaml(text: string): Record<string, YamlValue> {
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const out: Record<string, YamlValue> = {};
  // The block being filled: [key at the top, its indentation, its value].
  let block: { key: string; value: Record<string, YamlValue> | YamlValue[] | null } | null = null;
  const lines = text.split(/\r?\n/);
  lines.forEach((line, n) => {
    const where = `site.yml line ${n + 1}`;
    if (/^\s*(#.*)?$/.test(line)) return;
    if (line === "---") return;
    const indent = line.match(/^ */)![0].length;
    const body = line.slice(indent);
    if (line.includes("\t")) throw new Error(`${where}: use spaces, not tabs, for indentation`);
    if (indent === 0) {
      const m = body.match(/^([A-Za-z0-9_-]+):(?:\s+(.*))?$/);
      if (!m) throw new Error(`${where}: expected "key: value"`);
      const [, key, rest] = m;
      if (rest === undefined || scalar(rest) === "") {
        block = { key, value: null };
        out[key] = {};
      } else {
        block = null;
        out[key] = scalar(rest);
      }
      return;
    }
    if (!block) throw new Error(`${where}: indented line without a "key:" line above it`);
    const b: { key: string; value: Record<string, YamlValue> | YamlValue[] | null } = block;
    const item = body.match(/^-\s+(.*)$/);
    if (item) {
      if (b.value && !Array.isArray(b.value)) throw new Error(`${where}: a list item among "key: value" lines`);
      b.value ??= [];
      (b.value as YamlValue[]).push(scalar(item[1]));
    } else {
      const m = body.match(/^([^:#]+?):\s+(.*)$/);
      if (!m) throw new Error(`${where}: expected "key: value" or "- item"`);
      if (Array.isArray(b.value)) throw new Error(`${where}: "key: value" among list items`);
      b.value ??= {};
      (b.value as Record<string, YamlValue>)[scalar(m[1])] = scalar(m[2]);
    }
    out[b.key] = b.value!;
  });
  return out;
}

/** Settings of a CSV-built site. */
export interface SiteConfig {
  /** Site name shown in the header and the title of every page. */
  name: string;
  /** Holding institution: the repository of every collection, and the IIIF provider. */
  agency: string;
  /** Short code of that repository (ArchivesSpace's repo_code). */
  repository_code: string;
  language: Lang;
  /** Path the site is served under, "/" or e.g. "/my-archive/" (GitHub Pages project sites). */
  base: string;
  /** Absolute URL of the site, without a trailing slash; empty when not set. */
  url: string;
  theme: "ldas" | "aspace";
  /** Agent role columns of records.csv besides the built-in creator, subject and source, with their display labels. */
  roles: Record<string, { en: string; ja: string }>;
  /** Kind of an agent named in records.csv but missing from agents.csv. */
  agent_kind: "person" | "corporate" | "family";
  /**
   * Publish the internal container fields: `location` (shelf, room) and `container_barcode`. Default false:
   * they are read from records.csv but left out of every output of the build (export.json, the downloadable
   * CSV, search index, per-collection JSON, EAD3, MARCXML, RiC-O). `container` is always public.
   */
  publish_locations: boolean;
  /**
   * Extra variant pairs for search, beyond the built-in table (kanji-variants.ts): "oldnew" repeated, "" when not set.
   * Written in site.yml as space-separated pairs, variant first: `search_variants: 髙高 嶋島`.
   */
  search_variants: string;
  /**
   * Background picture of the top page's search area: a file beside site.yml (jpg, jpeg, png or webp), "" when not set.
   * The build copies it into the site; the page darkens it so the white text stays readable.
   */
  hero_image: string;
  /** Credit line shown on the picture (author, licence), required with hero_image. */
  hero_credit: string;
  /** Where the credit links to (the picture's source page), "" when not set. */
  hero_credit_url: string;
}

export const BUILTIN_ROLES = ["creator", "subject", "source"] as const;

/**
 * Read site.yml into SiteConfig with defaults. Unknown keys are errors (a typo would otherwise
 * be silently ignored). `roles` may be a list (`- photographer`) or a map
 * (`photographer: 撮影者` sets the Japanese label, `photographer: "Photographer / 撮影者"` both).
 */
export function readSiteConfig(text: string | null): { site: SiteConfig; errors: string[] } {
  const y = text ? parseSimpleYaml(text) : {};
  const errors: string[] = [];
  const known = ["name", "agency", "repository_code", "language", "base", "url", "theme", "roles", "agent_kind", "publish_locations", "search_variants", "hero_image", "hero_credit", "hero_credit_url"];
  for (const k of Object.keys(y)) if (!known.includes(k)) errors.push(`site.yml: unknown key "${k}" (known: ${known.join(", ")})`);
  const str = (k: string, d: string) => {
    const v = y[k];
    if (v === undefined) return d;
    if (typeof v !== "string") {
      errors.push(`site.yml: "${k}" must be a single value`);
      return d;
    }
    return v;
  };
  const language = str("language", "ja");
  if (language !== "ja" && language !== "en") errors.push(`site.yml: language must be ja or en, not "${language}"`);
  const theme = str("theme", "aspace");
  if (theme !== "ldas" && theme !== "aspace") errors.push(`site.yml: theme must be ldas or aspace, not "${theme}"`);
  const agentKind = str("agent_kind", "person");
  if (!["person", "corporate", "family"].includes(agentKind)) errors.push(`site.yml: agent_kind must be person, corporate or family`);
  const pl = str("publish_locations", "no").trim().toLowerCase();
  if (!["yes", "true", "1", "on", "no", "false", "0", "off", ""].includes(pl)) errors.push(`site.yml: publish_locations must be yes or no, not "${pl}"`);
  let base = str("base", "/").trim() || "/";
  if (!base.startsWith("/")) base = "/" + base;
  if (!base.endsWith("/")) base += "/";
  const url = str("url", "").trim().replace(/\/+$/, "");
  if (url && !/^https?:\/\//.test(url)) errors.push(`site.yml: url must start with http:// or https://`);

  // search_variants: pairs of two characters, the variant then the form it is searched as.
  const variants: string[] = [];
  for (const p of str("search_variants", "").split(/[\s\u3000]+/).filter(Boolean)) {
    const c = Array.from(p.normalize("NFC"));
    if (c.length !== 2 || c[0] === c[1]) errors.push(`site.yml: search_variants: "${p}" must be two different characters, the variant then the form it is searched as (e.g. 髙高)`);
    else variants.push(c[0] + c[1]);
  }

  // hero_image: a file name beside site.yml. A picture without a credit is refused: its terms nearly always ask for one.
  const heroImage = str("hero_image", "").trim();
  const heroCredit = str("hero_credit", "").trim();
  const heroCreditUrl = str("hero_credit_url", "").trim();
  if (heroImage) {
    if (/^[a-z]+:\/\//i.test(heroImage) || heroImage.split(/[\\/]/).includes("..")) errors.push(`site.yml: hero_image must be a file in the site folder, not "${heroImage}"`);
    else if (!/\.(jpe?g|png|webp)$/i.test(heroImage)) errors.push(`site.yml: hero_image must be a .jpg, .jpeg, .png or .webp file, not "${heroImage}"`);
    if (!heroCredit) errors.push(`site.yml: hero_image needs hero_credit (who made the picture and its licence)`);
  } else if (heroCredit || heroCreditUrl) errors.push(`site.yml: hero_credit and hero_credit_url need hero_image`);
  if (heroCreditUrl && !/^https?:\/\//.test(heroCreditUrl)) errors.push(`site.yml: hero_credit_url must start with http:// or https://`);

  const roles: SiteConfig["roles"] = {};
  const r = y.roles;
  const addRole = (key: string, labelText: string) => {
    const k = key.trim().toLowerCase();
    if (!/^[a-z][a-z0-9_]*$/.test(k)) return errors.push(`site.yml: role "${key}" must be lower-case letters, digits and _`);
    if ((BUILTIN_ROLES as readonly string[]).includes(k)) return; // built in
    const plain = k.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
    const [en, ja] = labelText.includes(" / ") ? labelText.split(" / ").map((s) => s.trim()) : [plain, labelText];
    roles[k] = { en: en || plain, ja: ja || en || plain };
  };
  if (Array.isArray(r)) r.forEach((x) => typeof x === "string" && addRole(x, ""));
  else if (r && typeof r === "object") for (const [k, v] of Object.entries(r)) addRole(k, typeof v === "string" ? v : "");
  else if (typeof r === "string" && r.trim()) errors.push(`site.yml: roles must be a list or a map`);

  const site: SiteConfig = {
    name: str("name", "Archives"),
    agency: str("agency", str("name", "Archives")),
    repository_code: str("repository_code", "main"),
    language: language === "en" ? "en" : "ja",
    base,
    url,
    theme: theme === "ldas" ? "ldas" : "aspace",
    roles,
    agent_kind: agentKind as SiteConfig["agent_kind"],
    publish_locations: ["yes", "true", "1", "on"].includes(pl),
    search_variants: variants.join(""),
    hero_image: heroImage,
    hero_credit: heroCredit,
    hero_credit_url: heroCreditUrl,
  };
  return { site, errors };
}
