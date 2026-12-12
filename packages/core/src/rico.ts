// RiC-O 1.1 export (Turtle), one file per collection.
// The mapping follows the reference converter ArchivesNationalesFR/rico-converter 3.0.0 (EAD 2002 → RiC-O 1.1),
// applied to archives-lite's own tables instead of EAD. The table and the choices C1-C9 that deviate from
// the converter are in docs/notes/rico-mapping.md. Every rico: term written here is checked against the
// official ontology file by packages/core/test/rico.test.ts.
// Pure function, like toEad3, so that it can run in a static build or in the browser.

import type { Agent, AgentRole, ArchivalRecord, DigitalObject, Repository, Subject } from "./model.ts";
import { childrenMap } from "./model.ts";
import { iso639b } from "./ead3.ts";

export interface RicoFile {
  d: DigitalObject;
  /** Absolute URL of the file. */
  url: string;
  /** Absolute URL of the IIIF manifest that shows this file, if any (choice C8). */
  manifest?: string | null;
}

export interface RicoInput {
  records: ArchivalRecord[]; // the whole subtree, root included
  rootId: number;
  agents?: { record_id: number; role: AgentRole; agent: Agent }[];
  subjects?: { record_id: number; subject: Subject }[];
  /** Published files only, in display order. */
  files?: RicoFile[];
  repository?: Repository | null;
  /** Base of the URIs, ending with "/" (for example https://example.org/rico/). */
  base: string;
  /** Language tag of the literals. */
  lang?: string;
  generatedAt?: string;
}

export const RICO_NS = "https://www.ica.org/standards/RiC/ontology#";
const RST = "https://www.ica.org/standards/RiC/vocabularies/recordSetTypes#";

/** Level → class and record set type, as rico-converter's ead2rico.xslt. */
const LEVEL_TO_RICO: Record<string, { cls: "RecordSet" | "Record"; setType?: string }> = {
  fonds: { cls: "RecordSet", setType: "Fonds" },
  collection: { cls: "RecordSet", setType: "Collection" },
  subfonds: { cls: "RecordSet" },
  series: { cls: "RecordSet", setType: "Series" },
  subseries: { cls: "RecordSet", setType: "Series" },
  file: { cls: "RecordSet", setType: "File" },
  item: { cls: "Record" },
};

const AGENT_CLASS: Record<string, string> = { person: "Person", corporate: "CorporateBody", family: "Family" };

/** A Turtle string literal (short form, escaped). */
export function ttlString(s: string): string {
  return '"' + s.replace(/[\\"\n\r\t]/g, (c) => ({ "\\": "\\\\", '"': '\\"', "\n": "\\n", "\r": "\\r", "\t": "\\t" })[c]!) + '"';
}

/** Characters that may not appear in a Turtle IRI reference. */
const BAD_IRI = /[\u0000- <>"{}|\\^`]/;
const iri = (u: string) => `<${u}>`;
/** An external IRI from the data (authority URI, file URL): only http(s) without forbidden characters. */
const safeIri = (u: string | null | undefined): string | null =>
  u && /^https?:\/\//i.test(u) && !BAD_IRI.test(u) ? iri(u) : null;

/** A normalised date (YYYY, YYYY-MM or YYYY-MM-DD) with its XML Schema datatype, or null. */
export function typedDate(v: string | null): string | null {
  if (!v) return null;
  if (/^\d{4}$/.test(v)) return `${ttlString(v)}^^xsd:gYear`;
  if (/^\d{4}-\d{2}$/.test(v)) return `${ttlString(v)}^^xsd:gYearMonth`;
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return `${ttlString(v)}^^xsd:date`;
  return null;
}

/** A number as an xsd:decimal literal (no exponent form). */
const decimal = (n: number) => `"${/e/i.test(String(n)) ? n.toFixed(10).replace(/\.?0+$/, "") : String(n)}"^^xsd:decimal`;

/** One subject: predicate → objects, written as a Turtle block. */
class Node {
  private props: [string, string][] = [];
  readonly id: string;
  constructor(id: string, types: string[]) {
    this.id = id;
    for (const t of types) this.props.push(["a", t]);
  }
  add(p: string, o: string | null | undefined): this {
    if (o) this.props.push([p, o]);
    return this;
  }
  toString(): string {
    return `${this.id}\n` + this.props.map(([p, o], i) => `    ${p} ${o}${i === this.props.length - 1 ? " ." : " ;"}`).join("\n") + "\n";
  }
}

export function toRicoTurtle(input: RicoInput): string {
  const lang = input.lang ?? "ja";
  const lit = (s: string | null | undefined) => (s && s.trim() ? `${ttlString(s.trim())}@${lang}` : null);
  const plain = (s: string | null | undefined) => (s && s.trim() ? ttlString(s.trim()) : null);
  // Own nodes are written relative to @base, which keeps a large collection under the 25 MiB asset limit.
  const u = (path: string) => iri(path);
  const rr = (id: number) => u(`recordResource/${id}`);
  const inst = (id: number, n: number) => u(`instantiation/${id}-i${n}`);
  const agentUri = (a: Agent) => u(`agent/${a.id}`);
  const thingUri = (s: Subject) => u(`thing/${s.id}`);

  const byId = new Map(input.records.map((r) => [r.id, r]));
  const root = byId.get(input.rootId);
  if (!root) throw new Error(`root ${input.rootId} not in records`);
  const kids = childrenMap(input.records);
  const agentsOf = new Map<number, { role: AgentRole; agent: Agent }[]>();
  for (const a of input.agents ?? []) agentsOf.set(a.record_id, [...(agentsOf.get(a.record_id) ?? []), a]);
  const subjectsOf = new Map<number, Subject[]>();
  for (const s of input.subjects ?? []) subjectsOf.set(s.record_id, [...(subjectsOf.get(s.record_id) ?? []), s.subject]);
  const filesOf = new Map<number, RicoFile[]>();
  for (const f of input.files ?? []) filesOf.set(f.d.record_id, [...(filesOf.get(f.d.record_id) ?? []), f]);

  const repo = input.repository ?? null;
  const repoUri = repo ? u(`agent/repository-${encodeURIComponent(repo.code)}`) : null;

  const out: Node[] = [];
  const agentsSeen = new Map<number, Agent>();
  const subjectsSeen = new Map<number, Subject>();
  const languagesSeen = new Set<string>();

  const record = (r: ArchivalRecord, parent: ArchivalRecord | null, prev: ArchivalRecord | null, next: ArchivalRecord | null) => {
    const lv = LEVEL_TO_RICO[r.level] ?? { cls: "RecordSet" as const };
    const n = new Node(rr(r.id), [`rico:${lv.cls}`, "rico:RecordResource"]);
    if (lv.setType) n.add("rico:hasRecordSetType", iri(RST + lv.setType));
    n.add("rico:title", lit(r.title)).add("rdfs:label", lit(r.title));
    n.add("rico:identifier", plain(r.identifier)); // C1: also on the RecordResource
    // Dates: typed bounds from date_begin/date_end, a single typed rico:date when equal, and the text as written.
    if (r.date_begin && r.date_end && r.date_begin === r.date_end) n.add("rico:date", typedDate(r.date_begin));
    else {
      n.add("rico:beginningDate", typedDate(r.date_begin));
      n.add("rico:endDate", typedDate(r.date_end));
    }
    n.add("rico:date", lit(r.date_expression));
    n.add("rico:history", lit(r.creator_note));
    n.add("rico:scopeAndContent", lit(r.scope_content));
    n.add("rico:structure", lit(r.arrangement));
    n.add("rico:conditionsOfAccess", lit(r.access_conditions));
    n.add("rico:conditionsOfUse", lit(r.reproduction_conditions));
    n.add("rico:generalDescription", lit(r.notes)); // C2
    // Optional ISAD(G) fields (C10, docs/notes/rico-mapping.md): as rico-converter maps the EAD elements.
    if (lv.cls === "RecordSet") n.add("rico:accruals", lit(r.accruals)); // domain RecordSet
    n.add("rico:generalDescription", lit(r.finding_aids)); // otherfindaid
    n.add("rico:generalDescription", lit(r.originals_location)); // originalsloc (converter: rico:history, outside its 1.1 domain)
    n.add("rico:generalDescription", lit(r.copies_location)); // altformavail
    n.add("rico:generalDescription", lit(r.related_materials)); // relatedmaterial
    n.add("rico:generalDescription", lit(r.publication_note)); // bibliography
    // Notes with no ISAD(G) number (docs/notes/crosswalk.md, 2026-12-11): all general descriptions, as the other notes without a closer property.
    for (const t of [r.abstract, r.legal_status, r.preferred_citation, r.separated_material, r.file_plan]) n.add("rico:generalDescription", lit(t));
    for (const c of (r.container ?? "").split(";").map((x) => x.trim()).filter(Boolean)) n.add("rico:generalDescription", lit(`Container: ${c}`));
    const langs = [...new Set((r.language ?? "").split(";").map((c) => c.trim()).filter(Boolean).map(iso639b))];
    const langProp = lv.cls === "Record" ? "rico:hasOrHadLanguage" : langs.length === 1 ? "rico:hasOrHadAllMembersWithLanguage" : "rico:hasOrHadSomeMembersWithLanguage";
    for (const c of langs) {
      languagesSeen.add(c);
      n.add(langProp, u(`language/${encodeURIComponent(c)}`));
    }
    const hasPlace = !!r.place || (r.latitude != null && r.longitude != null);
    if (hasPlace) n.add("rico:isAssociatedWithPlace", u(`place/${r.id}`)); // C11
    if (parent) {
      const viaItem = (LEVEL_TO_RICO[parent.level]?.cls ?? "RecordSet") === "Record";
      n.add(viaItem ? "rico:isOrWasConstituentOf" : "rico:isDirectlyIncludedIn", rr(parent.id));
    }
    if (prev) n.add("rico:directlyFollowsInSequence", rr(prev.id));
    if (next) n.add("rico:directlyPrecedesInSequence", rr(next.id));
    for (const c of kids.get(r.id) ?? []) n.add(lv.cls === "Record" ? "rico:hasOrHadConstituent" : "rico:directlyIncludes", rr(c.id));
    for (const { role, agent } of agentsOf.get(r.id) ?? []) {
      agentsSeen.set(agent.id, agent);
      const p = role === "creator" ? "rico:hasOrganicProvenance" : role === "subject" ? "rico:hasOrHadSubject" : "rico:hasOrHadHolder"; // C6
      n.add(p, agentUri(agent));
    }
    for (const s of subjectsOf.get(r.id) ?? []) {
      subjectsSeen.set(s.id, s);
      n.add("rico:hasOrHadSubject", thingUri(s)); // C7: with or without an authority URI
    }
    if (r.id === root.id) n.add("rico:hasOrHadHolder", repoUri); // C3
    n.add("rico:hasOrHadInstantiation", inst(r.id, 1));
    const files = filesOf.get(r.id) ?? [];
    files.forEach((_, i) => n.add("rico:hasOrHadDigitalInstantiation", inst(r.id, i + 2)));
    out.push(n);

    // The description's instantiation (-i1): what rico-converter attaches to every component.
    const i1 = new Node(inst(r.id, 1), ["rico:Instantiation"]);
    i1.add("rico:title", lit(r.title)).add("rdfs:label", lit(r.title));
    i1.add("rico:identifier", plain(r.identifier));
    i1.add("rico:instantiationExtent", lit(r.extent));
    i1.add("rico:history", lit(r.custodial_history));
    i1.add("rico:history", lit(r.acquisition_source)); // acqinfo
    i1.add("rico:history", lit(r.appraisal)); // appraisal
    i1.add("rico:history", lit(r.archivist_note)); // processinfo
    i1.add("rico:physicalCharacteristicsNote", lit(r.physical_characteristics));
    i1.add("rico:physicalCharacteristicsNote", lit(r.physical_facet));
    i1.add("rico:physicalCharacteristicsNote", lit(r.material_specifics));
    i1.add("rico:instantiationExtent", lit(r.dimensions));
    i1.add("rico:history", lit(r.location ? `Location: ${r.location}` : null)); // present only when site.yml publishes locations
    i1.add("rico:conditionsOfAccess", lit(r.access_conditions));
    i1.add("rico:conditionsOfUse", lit(r.reproduction_conditions));
    i1.add("rico:isOrWasInstantiationOf", rr(r.id));
    if (r.id === root.id) i1.add("rico:hasOrHadHolder", repoUri);
    files.forEach((_, i) => i1.add("rico:hasOrHadDerivedInstantiation", inst(r.id, i + 2)));
    out.push(i1);

    // Digital files: one instantiation each, as rico-converter's daogrp: a digital instantiation of the
    // record resource, derived from -i1, carrying the record's title, conditions and holder.
    if (hasPlace) {
      const label = r.place ?? `${r.latitude}, ${r.longitude}`;
      const pl = new Node(u(`place/${r.id}`), ["rico:Place"]).add("rdfs:label", lit(label));
      if (r.latitude != null && r.longitude != null) {
        pl.add("rico:hasOrHadPhysicalLocation", u(`physicalLocation/${r.id}`));
        out.push(pl);
        out.push(new Node(u(`physicalLocation/${r.id}`), ["rico:PhysicalLocation"]).add("rico:hasOrHadCoordinates", u(`coordinates/${r.id}`)));
        out.push(
          new Node(u(`coordinates/${r.id}`), ["rico:Coordinates"])
            .add("rico:latitude", decimal(r.latitude))
            .add("rico:longitude", decimal(r.longitude)),
        );
      } else out.push(pl);
    }

    files.forEach((f, i) => {
      const di = new Node(inst(r.id, i + 2), ["rico:Instantiation"]);
      const label = f.d.title?.trim() || `${r.title} (${i + 1})`;
      di.add("rdfs:label", lit(label));
      di.add("rico:title", lit(r.title));
      di.add("rico:identifier", plain(r.identifier));
      di.add("rico:generalDescription", lit(f.d.title));
      di.add("rico:conditionsOfAccess", lit(r.access_conditions));
      di.add("rico:conditionsOfUse", lit(r.reproduction_conditions));
      if (r.id === root.id) di.add("rico:hasOrHadHolder", repoUri);
      di.add("rico:isOrWasDigitalInstantiationOf", rr(r.id));
      di.add("rico:isOrWasDerivedFromInstantiation", inst(r.id, 1));
      di.add("dc:format", plain(f.d.mime));
      di.add("rdfs:seeAlso", safeIri(f.url));
      di.add("rdfs:seeAlso", safeIri(f.manifest)); // C8
      out.push(di);
    });

    const list = kids.get(r.id) ?? [];
    list.forEach((c, i) => record(c, r, list[i - 1] ?? null, list[i + 1] ?? null));
  };
  record(root, null, null, null);

  for (const a of agentsSeen.values()) {
    const n = new Node(agentUri(a), [...new Set([`rico:${AGENT_CLASS[a.kind] ?? "Agent"}`, "rico:Agent"])]);
    n.add("rdfs:label", lit(a.name));
    n.add("rico:hasOrHadAgentName", u(`agentName/${a.id}`));
    n.add("rico:date", lit(a.dates)); // C5: free text
    n.add("rico:history", lit(a.description));
    n.add("owl:sameAs", safeIri(a.authority_uri));
    out.push(n);
    out.push(
      new Node(u(`agentName/${a.id}`), ["rico:AgentName"])
        .add("rico:textualValue", lit(a.name))
        .add("rdfs:label", lit(a.name))
        .add("rico:isOrWasAgentNameOf", agentUri(a)),
    );
  }
  if (repo && repoUri) {
    const nameUri = u(`agentName/repository-${encodeURIComponent(repo.code)}`);
    out.push(new Node(repoUri, ["rico:CorporateBody", "rico:Agent"]).add("rdfs:label", lit(repo.name)).add("rico:hasOrHadAgentName", nameUri));
    out.push(
      new Node(nameUri, ["rico:AgentName"])
        .add("rico:textualValue", lit(repo.name))
        .add("rdfs:label", lit(repo.name))
        .add("rico:isOrWasAgentNameOf", repoUri),
    );
  }
  for (const c of languagesSeen) {
    const loc = /^[a-z]{3}$/.test(c) ? `http://id.loc.gov/vocabulary/iso639-2/${c}` : /^[a-z]{2}$/.test(c) ? `http://id.loc.gov/vocabulary/iso639-1/${c}` : null;
    out.push(new Node(u(`language/${encodeURIComponent(c)}`), ["rico:Language"]).add("rdfs:label", plain(c)).add("owl:sameAs", safeIri(loc)));
  }
  for (const s of subjectsSeen.values()) {
    out.push(new Node(thingUri(s), ["rico:Concept"]).add("rdfs:label", lit(s.term)).add("owl:sameAs", safeIri(s.authority_uri)));
  }

  const when = input.generatedAt ?? new Date().toISOString();
  const head = [
    `# RiC-O 1.1 export of collection ${root.id}, generated by archives-lite at ${when}.`,
    `# Mapping: docs/notes/rico-mapping.md (follows rico-converter 3.0.0, with choices C1-C9).`,
    `@base <${input.base}> .`,
    `@prefix rico: <${RICO_NS}> .`,
    `@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .`,
    `@prefix owl: <http://www.w3.org/2002/07/owl#> .`,
    `@prefix xsd: <http://www.w3.org/2001/XMLSchema#> .`,
    `@prefix dc: <http://purl.org/dc/elements/1.1/> .`,
    "",
  ].join("\n");
  return head + "\n" + out.map(String).join("\n");
}
