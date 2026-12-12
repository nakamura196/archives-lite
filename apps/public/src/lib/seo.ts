// Helpers for search-engine and social-card metadata: base-aware URLs, descriptions, JSON-LD.
import { news } from "./news.ts";
import type { ArchivalRecord } from "@archives-lite/core";
import { LEVEL_LABELS, label } from "@archives-lite/core";
import { agencyName, absoluteUrl, lang, siteName } from "./site.ts";
import { withBase } from "./url.ts";
import { ancestors, recordById, hasOwnPage, pageRecords, agents, subjects } from "./data.ts";

export { withBase };
/** Absolute, base-aware URL of a site path (absoluteUrl adds the base). */
export const siteUrlFor = (path: string) => absoluteUrl(path);

/** Collapses whitespace and cuts to n characters (with "…"), for meta descriptions. */
export function clip(text: string, n = 160): string {
  const t = text.replace(/\s+/g, " ").trim();
  return t.length > n ? t.slice(0, n - 1) + "…" : t;
}

/** Records the export marks as unpublished must never reach the sitemap or structured data. */
export const isPublished = (r: ArchivalRecord) => (r.published as unknown) !== 0 && (r.published as unknown) !== false;

const levelName = (r: ArchivalRecord) => label(LEVEL_LABELS, r.level, lang);

/** scope_content when present, else "<level>「title」<date>。<parent collection> に収録。". */
export function recordDescription(r: ArchivalRecord): string {
  if (r.scope_content?.trim()) return clip(r.scope_content);
  const trail = ancestors(r).filter(isPublished);
  const parts = [`${levelName(r)}「${r.title}」`];
  if (r.date_expression) parts.push(`${r.date_expression}`);
  let s = parts.join("　");
  const root = trail[0];
  if (root) s += `。${root.title} に収録`;
  return clip(s + `（${agencyName}）`);
}

type Json = Record<string, unknown>;

/** BreadcrumbList; hrefs are site paths (base is added here), the last item has no link target need. */
export function breadcrumbLd(items: { name: string; path: string }[]): Json {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: it.name,
      item: siteUrlFor(it.path),
    })),
  };
}

/** schema.org Collection (fonds) or ArchiveComponent (anything below) for a published record. */
export function recordLd(r: ArchivalRecord): Json[] {
  const trail = ancestors(r);
  const parent = r.parent_id != null ? recordById.get(r.parent_id) : undefined;
  const url = siteUrlFor(`/records/${r.id}/`);
  const ld: Json = {
    "@context": "https://schema.org",
    "@type": r.parent_id == null ? "Collection" : "ArchiveComponent",
    "@id": url,
    url,
    name: r.title,
    description: recordDescription(r),
    inLanguage: lang,
    holdingArchive: { "@type": "ArchiveOrganization", name: agencyName },
  };
  if (r.identifier) ld.identifier = r.identifier;
  if (r.date_begin && r.date_end && r.date_begin !== r.date_end) ld.temporalCoverage = `${r.date_begin}/${r.date_end}`;
  else if (r.date_begin) ld.dateCreated = r.date_begin;
  else if (r.date_expression) ld.temporalCoverage = r.date_expression;
  if (r.extent) ld.size = r.extent;
  if (parent && isPublished(parent) && hasOwnPage(parent)) {
    ld.isPartOf = { "@type": parent.parent_id == null ? "Collection" : "ArchiveComponent", "@id": siteUrlFor(`/records/${parent.id}/`), name: parent.title };
  }
  const crumbs = [...trail.filter((a) => isPublished(a) && hasOwnPage(a)), r].map((a) => ({ name: a.title, path: `/records/${a.id}/` }));
  return [ld, breadcrumbLd([{ name: siteName, path: "/" }, ...crumbs])];
}

/** Site paths that belong in the sitemap: published pages only, first page of each list. */
export function sitemapPaths(): string[] {
  return [
    "/", "/collections/", "/agents/", "/subjects/",
    ...(news.length > 0 ? ["/news/", ...news.map((n) => `/news/${n.id}/`)] : []),
    ...pageRecords.filter(isPublished).map((r) => `/records/${r.id}/`),
    ...agents.map((a) => `/agents/${a.id}/`),
    ...subjects.map((s) => `/subjects/${s.id}/`),
  ];
}
/** The sitemap protocol allows 50,000 URLs per file. */
export const SITEMAP_MAX = 50_000;
export const sitemapChunks = (): string[][] => {
  const all = sitemapPaths();
  const out: string[][] = [];
  for (let i = 0; i < all.length; i += SITEMAP_MAX) out.push(all.slice(i, i + SITEMAP_MAX));
  return out;
};
export const xmlEscape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
