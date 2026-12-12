// MARC 21 export (MARCXML): one bibliographic record for a whole collection, as ArchivesSpace does.
// Only the top-level record is described; the levels below are in the EAD3 file. The choice of fields follows
// ArchivesSpace's exporter (backend/app/exporters/models/marc21.rb). Differences: text is passed on as written
// (no punctuation is added to names and titles), related materials go to 544 $n (note) instead of $d (title),
// and a creator note goes to 720 (uncontrolled name). Pure function, like toEad3.

import type { Agent, AgentRole, ArchivalRecord, Subject } from "./model.ts";
import { containerList, extentList } from "./model.ts";
import { escapeXml, iso639b } from "./ead3.ts";

export interface MarcInput {
  /** The top-level record of the collection. */
  record: ArchivalRecord;
  /** Links of any records; only those of `record` are used. */
  agents?: { record_id: number; role: AgentRole; agent: Agent }[];
  subjects?: { record_id: number; subject: Subject }[];
  /** Who made the description (040). */
  agencyName: string;
  /** Who holds the material (852); the agency when absent. */
  repositoryName?: string | null;
  /** Language of the description, ISO 639 (040 $b). */
  catalogLanguage?: string;
  /** Address of the collection's page (856). */
  url?: string;
  generatedAt?: string;
}

type Subfield = [code: string, value: string | null | undefined];

/** MARC subfields hold no line breaks: paragraphs are joined with a space. */
const flat = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();

/** Three-letter language codes only: MARC has no place for others. */
function marcLanguages(language: string | null | undefined): string[] {
  const codes = (language ?? "").split(";").map((c) => iso639b(c.trim())).filter((c) => /^[a-z]{3}$/.test(c));
  return [...new Set(codes)];
}

/** 008, 40 characters: date entered, type of date, two years, place (unknown), language, source. */
function field008(r: ArchivalRecord, when: string, langs: string[]): string {
  const b = r.date_begin?.slice(0, 4);
  const e = r.date_end?.slice(0, 4);
  const dates = !b && !e ? "nuuuuuuuu" : b === e ? `s${b}    ` : `i${b ?? "uuuu"}${e ?? "uuuu"}`;
  const lang = langs.length > 1 ? "mul" : langs[0] ?? "|||";
  return when.slice(2, 10).replace(/-/g, "") + dates + "xx " + " ".repeat(17) + lang + " d";
}

/** Second indicator (and $2) of a 6XX field for a vocabulary name. */
function source(scheme: string | null): { ind2: string; code?: string } {
  const s = (scheme ?? "").trim().toLowerCase();
  if (s === "lcsh") return { ind2: "0" };
  if (s === "mesh") return { ind2: "2" };
  return /^[a-z0-9-]+$/.test(s) ? { ind2: "7", code: s } : { ind2: "4" };
}

export function toMarcXml(input: MarcInput): string {
  const r = input.record;
  const when = input.generatedAt ?? new Date().toISOString();
  const langs = marcLanguages(r.language);
  const agents = (input.agents ?? []).filter((a) => a.record_id === r.id);
  const subjects = (input.subjects ?? []).filter((s) => s.record_id === r.id).map((s) => s.subject);

  const fields: { tag: string; xml: string }[] = [];
  const df = (tag: string, ind: string, ...sfs: Subfield[]) => {
    const body = sfs.map(([c, v]) => [c, flat(v)]).filter(([, v]) => v);
    if (!body.length) return;
    const sub = body.map(([c, v]) => `      <subfield code="${c}">${escapeXml(v)}</subfield>\n`).join("");
    fields.push({ tag, xml: `    <datafield tag="${tag}" ind1="${ind[0]}" ind2="${ind[1]}">\n${sub}    </datafield>\n` });
  };
  /** X00 for people and families, X10 for organisations. */
  const name = (hundred: string, a: Agent, ind2: string, relator?: string) => {
    const corporate = a.kind === "corporate";
    const ind1 = corporate ? "2" : a.kind === "family" ? "3" : /[,，]/.test(a.name) ? "1" : "0";
    df(hundred + (corporate ? "10" : "00"), ind1 + ind2, ["a", a.name], ["d", corporate ? null : a.dates], ["e", relator], ["0", a.authority_uri]);
  };

  const catLang = marcLanguages(input.catalogLanguage)[0];
  df("040", "  ", ["a", input.agencyName], ["b", catLang], ["c", input.agencyName]);
  df("041", "  ", ...langs.map((c): Subfield => ["a", c]));
  df("099", "  ", ["a", r.identifier]);

  const creators = agents.filter((a) => a.role === "creator");
  creators.forEach(({ agent }, i) => name(i === 0 ? "1" : "7", agent, " ", "creator"));
  for (const { role, agent } of agents) {
    if (role === "subject") name("6", agent, "4");
    else if (role !== "creator") name("7", agent, " ", role === "source" ? "former owner" : role); // a site may define more roles
  }
  df("720", "  ", ["a", r.creator_note]);

  const dates = r.date_expression ?? [...new Set([r.date_begin, r.date_end])].filter(Boolean).join(" - ");
  df("245", `${creators.length ? 1 : 0}0`, ["a", r.title], ["f", dates]);
  for (const x of extentList(r.extent)) df("300", "  ", ["a", x]);
  df("300", "  ", ["c", r.dimensions]);
  df("340", "  ", ["a", r.physical_facet]);
  df("351", "  ", ["a", r.arrangement], ["c", r.level]);

  for (const n of [r.notes, r.physical_characteristics, r.material_specifics, r.legal_status, r.file_plan, r.archivist_note, r.rules_conventions, r.description_dates]) df("500", "  ", ["a", n]);
  for (const c of containerList(r.container)) df("500", "  ", ["a", `Container: ${c}`]);
  df("506", "  ", ["a", r.access_conditions]);
  df("520", "3 ", ["a", r.abstract]);
  df("520", "2 ", ["a", r.scope_content]);
  df("524", "  ", ["a", r.preferred_citation]);
  df("535", "1 ", ["a", r.originals_location]);
  df("535", "2 ", ["a", r.copies_location]);
  df("540", "  ", ["a", r.reproduction_conditions]);
  df("541", "1 ", ["a", r.acquisition_source]);
  df("544", "  ", ["n", r.related_materials]);
  df("544", "0 ", ["a", r.separated_material]);
  df("545", "  ", ["a", r.admin_history]);
  df("546", "  ", ["a", r.language_note]);
  df("555", "0 ", ["a", r.finding_aids]);
  df("561", "1 ", ["a", r.custodial_history]);
  df("581", "  ", ["a", r.publication_note]);
  df("583", "1 ", ["a", r.appraisal]);
  df("584", "  ", ["a", r.accruals]);

  for (const s of subjects) {
    const { ind2, code } = source(s.scheme);
    df("650", ` ${ind2}`, ["a", s.term], ["2", code], ["0", s.authority_uri]);
  }
  df("651", " 4", ["a", r.place]);
  df("852", "  ", ["a", input.repositoryName ?? input.agencyName], ["c", r.location]);
  df("856", "42", ["u", input.url], ["z", input.url && "Finding aid online"]);

  fields.sort((a, b) => a.tag.localeCompare(b.tag)); // stable: the order within a tag is kept
  // Leader: new, mixed materials, collection (or single item), archival control, Unicode.
  const leader = `00000np${r.level === "item" ? "m" : "c"}aa2200000 u 4500`;
  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n<collection xmlns="http://www.loc.gov/MARC21/slim">\n  <record>\n` +
    `    <leader>${leader}</leader>\n` +
    `    <controlfield tag="001">r${r.id}</controlfield>\n` +
    `    <controlfield tag="005">${when.slice(0, 19).replace(/[-:T]/g, "")}.0</controlfield>\n` +
    `    <controlfield tag="008">${field008(r, when, langs)}</controlfield>\n` +
    fields.map((f) => f.xml).join("") +
    `  </record>\n</collection>\n`
  );
}
