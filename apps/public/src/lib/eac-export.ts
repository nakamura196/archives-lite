// What the EAC-CPF files need: for each agent, the public records it is linked to with absolute addresses.
// Only public data is in the export, so nothing is widened here. The mode (one file per agent, or a few combined
// files) is decided in data.ts (eacMode).
import { toEacCpf, toEacCpfParts } from "@archives-lite/core";
import type { Agent, EacInput } from "@archives-lite/core";
import { agentById, agents, eacMode, exportedAt, recordHref, recordsOfAgent } from "./data.ts";
import { absoluteUrl, agencyName } from "./site.ts";

export const eacInput = (agent: Agent): EacInput => ({
  agent,
  records: recordsOfAgent(agent.id).map(({ role, record }) => ({
    role, title: record.title, identifier: record.identifier, url: absoluteUrl(recordHref(record)),
  })),
  agencyName,
  generatedAt: exportedAt,
});

let combined: string[] | null = null;
const parts = () => (combined ??= toEacCpfParts(agents.map(eacInput)));

/** Route parameters: "<agent id>" per agent, or "agents", "agents-2", ... for the combined files. */
export function eacParams() {
  if (eacMode === "files") return agents.map((a) => ({ params: { id: String(a.id) } }));
  if (eacMode === "combined") return parts().map((_, k) => ({ params: { id: k === 0 ? "agents" : `agents-${k + 1}` } }));
  return [];
}

export function eacBody(id: string): string {
  if (eacMode === "combined") return parts()[id === "agents" ? 0 : Number(id.slice("agents-".length)) - 1];
  return toEacCpf(eacInput(agentById.get(Number(id))!));
}
