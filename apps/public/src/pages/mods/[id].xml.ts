// MODS files (a modsCollection) of the collections that have public files, generated at build time.
// One file per collection, not per record, keeps the file count within the Cloudflare free-plan limit;
// a very large collection is cut in parts that each stay under the size limit (see lib/digital-export.ts).
import type { APIRoute } from "astro";
import { exportBody, exportParams } from "../../lib/digital-export.ts";

export const getStaticPaths = () => exportParams("mods");

export const GET: APIRoute = ({ params }) =>
  new Response(exportBody("mods", params.id!), { headers: { "Content-Type": "application/xml; charset=utf-8" } });
