// Site-wide settings. The interface language is Japanese for now; labels come from
// @archives-lite/core, which also holds the English source strings.
import type { Lang } from "@archives-lite/core";
import { withBase, basePrefix } from "./url.ts";
import pkg from "../../package.json";
import { readExportMeta } from "../../export-meta.mjs";

// CSV builds carry the site settings in export.json (`site`); environment variables override them.
const exported = readExportMeta().site;

export const lang: Lang = exported?.language === "en" ? "en" : "ja";
export const siteName = import.meta.env.PUBLIC_SITE_NAME ?? (exported?.name || "archives-lite");
export const agencyName = import.meta.env.PUBLIC_AGENCY_NAME ?? (exported?.agency || "archives-lite");
/** Absolute URL of the site, without a trailing slash (same source as `site` in astro.config.mjs). */
export const siteUrl = (process.env.PUBLIC_SITE_URL ?? (exported?.url || "https://example.org")).replace(/\/+$/, "");
/** Absolute URL of a site path (root-relative, e.g. "/records/1/"): site URL + base + path. External URLs pass through. */
export const absoluteUrl = (path: string) => (/^https?:\/\//i.test(path) ? path : siteUrl + withBase(path));
/** Absolute URL of the site's root, with the base ("https://owner.github.io/repo"), no trailing slash. */
export const siteRoot = siteUrl + basePrefix;
/** Look of the public site: "aspace" (default; ArchivesSpace 4 public interface, modernised) or "ldas" (an optional theme: the LDAS design system, same author). */
export const theme: "ldas" | "aspace" = (process.env.PUBLIC_THEME ?? exported?.theme) === "ldas" ? "ldas" : "aspace";
/** site.yml hero_image (CSV builds): the picture behind the top page's search area, served at /<file>; null when not set. */
export const hero: { file: string; credit: string; creditUrl?: string } | null = exported?.hero ?? null;
export const version = pkg.version;
export const builtAt = new Date().toISOString();

export const ui = {
  collections: "資料群",
  search: "検索",
  searchInCollection: "この中を検索",
  digital: "デジタル資料",
  otherFiles: "その他のファイル",
  agents: "人物・団体",
  subjects: "件名",
  home: "トップ",
  children: "下位の記述",
  tree: "資料群の構成",
  files: "画像・ファイル",
  ead3: "EAD3 で取得",
  ead2002: "EAD 2002 で取得",
  eac: "EAC-CPF で取得",
  marc: "MARCXML で取得",
  mods: "MODS で取得",
  mets: "METS で取得",
  rico: "RiC-O で取得",
  noScript: "検索には JavaScript が必要です。資料群の一覧からたどることもできます。",
  version: "版",
  built: "生成",
  exported: "データ書き出し",
  relatedRecords: "関係する記述",
  notFound: "ページが見つかりません",
} as const;

export const recordPath = (id: number) => `/records/${id}/`;
export const agentPath = (id: number) => `/agents/${id}/`;
export const subjectPath = (id: number) => `/subjects/${id}/`;
export const fmtDate = (iso: string) => iso.slice(0, 10);

/** Labels of agent roles declared in site.yml (CSV builds), keyed by role. */
export const roleLabels = exported?.roleLabels ?? {};
