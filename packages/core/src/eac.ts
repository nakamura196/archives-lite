// EAC-CPF export (2010 revised schema, namespace urn:isbn:1-931666-33-4): one authority record per agent
// (person, corporate body, family). Only what the model holds is written: the name, the dates as written, the
// authority address, the free-text description (as <biogHist>), and the records the agent is linked to
// (<resourceRelation>). Nothing is invented. Where the schema demands a value the data has not got, the schema's own
// neutral value is used:
// - <maintenanceStatus> is "derived" (the record is made from a database, not edited by hand), like the EAD3 export;
// - <maintenanceAgency><agencyName> is the agency of the site; no agencyCode is written (it is optional);
// - <maintenanceEvent> is one event "derived" by a machine (archives-lite) at the time of the export;
// - <recordId> is "agent-<id>": the id of the agent in this site (the schema demands one).
// Not written because the model has no such data: languageDeclaration (it needs a script code), places, occupations,
// functions, relations between agents (cpfRelation), the sources of the description, the form of the name's
// authorisation (authorizedForm).
// Checked against the SAA/Staatsbibliothek Berlin schema (https://eac.staatsbibliothek-berlin.de/schema/cpf.xsd) with
// xmllint: see the test and docs/notes/ead2002-eac.md. Pure function.

import type { Agent, AgentRole } from "./model.ts";
import { escapeXml } from "./ead3.ts";

export const EAC_CPF_NS = "urn:isbn:1-931666-33-4";

export interface EacRecordLink {
  role: AgentRole | string;
  title: string;
  identifier?: string | null;
  /** Absolute address of the record's page. */
  url: string;
}

export interface EacInput {
  agent: Agent;
  /** The records the agent is linked to (public ones only; a record linked in two roles appears twice). */
  records: EacRecordLink[];
  agencyName: string;
  generatedAt?: string;
}

const ENTITY_TYPE: Record<string, string> = { person: "person", corporate: "corporateBody", family: "family" };
const attr = (name: string, v: string | null | undefined) => (v ? ` ${name}="${escapeXml(v)}"` : "");

/** An ISO 8601 date of EAC-CPF's standardDate (YYYY, YYYY-MM, YYYY-MM-DD) or nothing. */
const isoDate = (s: string) => (/^\d{4}(-\d{2}(-\d{2})?)?$/.test(s) ? s : null);
const dateEl = (tag: string, text: string) => `<${tag}${attr("standardDate", isoDate(text))}>${escapeXml(text)}</${tag}>`;

/**
 * The dates of an agent as <existDates>. "1880-1950", "1880-" and "-1950" become a <dateRange>, one date a <date>;
 * any other text ("fl. 12th century") is a <date> with the text only, with no standardDate.
 */
export function existDates(text: string): string {
  const t = text.trim();
  const range = /^(\d{4}(?:-\d{2}(?:-\d{2})?)?)?\s*[-–—~〜]\s*(\d{4}(?:-\d{2}(?:-\d{2})?)?)?$/.exec(t);
  if (range && (range[1] || range[2])) {
    return `<existDates><dateRange>${range[1] ? dateEl("fromDate", range[1]) : ""}${range[2] ? dateEl("toDate", range[2]) : ""}</dateRange></existDates>`;
  }
  return `<existDates>${dateEl("date", t)}</existDates>`;
}

/** The document element and what is inside it, with no XML declaration (a collection holds several). */
export function eacCpfElement(input: EacInput, indent = ""): string {
  const { agent: a } = input;
  const when = input.generatedAt ?? new Date().toISOString();
  const i1 = indent + "  ", i2 = i1 + "  ", i3 = i2 + "  ";
  let x = `${indent}<eac-cpf xmlns="${EAC_CPF_NS}" xmlns:xlink="http://www.w3.org/1999/xlink">\n`;
  x += `${i1}<control>\n`;
  x += `${i2}<recordId>agent-${a.id}</recordId>\n`;
  x += `${i2}<maintenanceStatus>derived</maintenanceStatus>\n`;
  x += `${i2}<maintenanceAgency><agencyName>${escapeXml(input.agencyName)}</agencyName></maintenanceAgency>\n`;
  x += `${i2}<maintenanceHistory><maintenanceEvent><eventType>derived</eventType><eventDateTime standardDateTime="${escapeXml(when)}">${escapeXml(when)}</eventDateTime><agentType>machine</agentType><agent>archives-lite</agent></maintenanceEvent></maintenanceHistory>\n`;
  x += `${i1}</control>\n`;
  x += `${i1}<cpfDescription>\n`;
  x += `${i2}<identity>\n`;
  if (a.authority_uri) x += `${i3}<entityId>${escapeXml(a.authority_uri)}</entityId>\n`;
  x += `${i3}<entityType>${ENTITY_TYPE[a.kind] ?? "person"}</entityType>\n`;
  x += `${i3}<nameEntry><part>${escapeXml(a.name)}</part></nameEntry>\n`;
  // The reading used to sort the indexes (kana for a kanji name) is a second form of the name.
  if (a.sort_name && a.sort_name !== a.name) x += `${i3}<nameEntry localType="sort_name"><part>${escapeXml(a.sort_name)}</part></nameEntry>\n`;
  x += `${i2}</identity>\n`;
  const description = (a.description ?? "").split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  if (a.dates?.trim() || description.length) {
    x += `${i2}<description>\n`;
    if (a.dates?.trim()) x += `${i3}${existDates(a.dates)}\n`;
    if (description.length) x += `${i3}<biogHist>${description.map((p) => `<p>${escapeXml(p)}</p>`).join("")}</biogHist>\n`;
    x += `${i2}</description>\n`;
  }
  if (input.records.length) {
    x += `${i2}<relations>\n`;
    for (const l of input.records) {
      const type = l.role === "creator" ? "creatorOf" : l.role === "subject" ? "subjectOf" : "other";
      x += `${i3}<resourceRelation resourceRelationType="${type}" xlink:type="simple" xlink:href="${escapeXml(l.url)}">`;
      x += `<relationEntry>${escapeXml(l.title)}</relationEntry>`;
      if (l.identifier) x += `<relationEntry localType="identifier">${escapeXml(l.identifier)}</relationEntry>`;
      // "other" covers every other role: say which one.
      if (type === "other") x += `<descriptiveNote><p>${escapeXml(String(l.role))}</p></descriptiveNote>`;
      x += `</resourceRelation>\n`;
    }
    x += `${i2}</relations>\n`;
  }
  x += `${i1}</cpfDescription>\n${indent}</eac-cpf>\n`;
  return x;
}

/** One authority record as a document of its own. */
export function toEacCpf(input: EacInput): string {
  return `<?xml version="1.0" encoding="UTF-8"?>\n${eacCpfElement(input)}`;
}

/** Size of a string in UTF-8 bytes (the files are limited in bytes, and Japanese text takes three per character). */
export const utf8Length = (s: string) => {
  let n = 0;
  for (const ch of s) { const c = ch.codePointAt(0)!; n += c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4; }
  return n;
};

/**
 * Many authority records in a few files (for a site that cannot afford one file per agent): each part is an
 * <eacCpfCollection> element, which is NOT part of EAC-CPF (the standard has no wrapper for several records, like
 * <modsCollection> in MODS); every <eac-cpf> inside is a complete, valid record. A part is cut when it passes `maxBytes`.
 */
export function toEacCpfParts(inputs: EacInput[], maxBytes = 20_000_000): string[] {
  const head = `<?xml version="1.0" encoding="UTF-8"?>\n<eacCpfCollection xmlns="${EAC_CPF_NS}">\n`;
  const foot = `</eacCpfCollection>\n`;
  const parts: string[] = [];
  let cur = head, size = utf8Length(head);
  const headSize = utf8Length(head);
  for (const input of inputs) {
    const el = eacCpfElement(input, "  ");
    const n = utf8Length(el);
    if (size + n > maxBytes && size > headSize) {
      parts.push(cur + foot);
      cur = head;
      size = headSize;
    }
    cur += el;
    size += n;
  }
  parts.push(cur + foot);
  return parts;
}
