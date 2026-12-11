// robots.txt: everything is public except the search page; points to the sitemap index.
import type { APIRoute } from "astro";
import { siteUrlFor, withBase } from "../lib/seo.ts";

export const GET: APIRoute = () =>
  new Response(
    `User-agent: *\nAllow: /\nDisallow: ${withBase("/search/")}\n\nSitemap: ${siteUrlFor("/sitemap.xml")}\n`,
    { headers: { "Content-Type": "text/plain; charset=utf-8" } },
  );
