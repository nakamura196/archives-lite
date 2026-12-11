// Sitemap index: one entry per sitemap-<n>.xml (at most 50,000 URLs each).
import type { APIRoute } from "astro";
import { exportedAt } from "../lib/data.ts";
import { siteUrlFor, sitemapChunks, xmlEscape } from "../lib/seo.ts";

export const GET: APIRoute = () => {
  const lastmod = exportedAt.slice(0, 10);
  const body = sitemapChunks()
    .map((_, i) => `  <sitemap><loc>${xmlEscape(siteUrlFor(`/sitemap-${i + 1}.xml`))}</loc><lastmod>${lastmod}</lastmod></sitemap>`)
    .join("\n");
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</sitemapindex>\n`,
    { headers: { "Content-Type": "application/xml; charset=utf-8" } },
  );
};
