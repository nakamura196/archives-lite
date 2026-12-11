// One sitemap file (urlset). Only published pages; see sitemapPaths() in lib/seo.ts.
import type { APIRoute } from "astro";
import { exportedAt } from "../lib/data.ts";
import { siteUrlFor, sitemapChunks, xmlEscape } from "../lib/seo.ts";

export function getStaticPaths() {
  return sitemapChunks().map((paths, i) => ({ params: { n: String(i + 1) }, props: { paths } }));
}

export const GET: APIRoute = ({ props }) => {
  const lastmod = exportedAt.slice(0, 10);
  const body = (props.paths as string[])
    .map((p) => `  <url><loc>${xmlEscape(siteUrlFor(p))}</loc><lastmod>${lastmod}</lastmod></url>`)
    .join("\n");
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`,
    { headers: { "Content-Type": "application/xml; charset=utf-8" } },
  );
};
