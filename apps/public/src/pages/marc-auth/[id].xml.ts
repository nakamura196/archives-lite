// MARC 21 authority records (MARCXML) of all agents: /marc-auth/agents.xml, and agents-2.xml, ... above 20 MB.
import type { APIRoute } from "astro";
import { toMarcAuthorityParts } from "@archives-lite/core";
import { agents, exportedAt } from "../../lib/data.ts";
import { agencyName } from "../../lib/site.ts";

export const getStaticPaths = () =>
  toMarcAuthorityParts({ agents, agencyName, generatedAt: exportedAt }).map((xml, k) => ({ params: { id: k ? `agents-${k + 1}` : "agents" }, props: { xml } }));

export const GET: APIRoute = ({ props }) => new Response(props.xml, { headers: { "Content-Type": "application/xml; charset=utf-8" } });
