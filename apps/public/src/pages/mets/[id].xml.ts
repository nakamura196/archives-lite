// METS files of the collections that have public files, generated at build time (same layout as /mods/).
import type { APIRoute } from "astro";
import { exportBody, exportParams } from "../../lib/digital-export.ts";

export const getStaticPaths = () => exportParams("mets");

export const GET: APIRoute = ({ params }) =>
  new Response(exportBody("mets", params.id!), { headers: { "Content-Type": "application/xml; charset=utf-8" } });
