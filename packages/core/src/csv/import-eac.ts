// EAC-CPF (the 2010 form, namespace urn:isbn:1-931666-33-4, and the 2.0 form, https://archivists.org/ns/eac/v2) -> agents.
// One <cpfDescription> is one agent of agents.csv: the authorized name, the kind, the dates of existence, the identifier
// (an http address) and the history. Everything else is counted as left out (import-xml.ts reports it).
// The two forms differ in names: 2010 has <eac-cpf>, <entityId>, <entityType>person</entityType>, <authorizedForm>;
// 2.0 has <eac> (some files <eacCpf>), <identityId>, <entityType value="person"/>, nameEntry/@status.

import { blocks, descendants, elements, inline, kid, kids, squash, type Builder, type XmlNode } from "./import-build.ts";

export const EAC_2010_NS = "urn:isbn:1-931666-33-4";
export const EAC_2_NS = "https://archivists.org/ns/eac/v2";

/** True when a root element is an EAC-CPF file of either form. */
export function isEac(root: XmlNode): boolean {
  if (root.name === "eac-cpf" || root.name === "eacCpfCollection") return true;
  if (root.name !== "eac" && root.name !== "eacCpf") return false;
  return root.ns === EAC_2_NS || root.ns === EAC_2010_NS || !!kid(root, "cpfDescription", "multipleIdentities");
}

const KINDS: Record<string, "person" | "corporate" | "family"> = { person: "person", corporatebody: "corporate", family: "family" };

/** The name parts joined: ", " (surname, forename); a space between parts that are all CJK, as such names are written. */
function nameText(entry: XmlNode): string {
  const parts = kids(entry, "part").map((p) => inline(p)).filter(Boolean);
  const cjk = parts.length > 1 && parts.every((p) => /[぀-ヿ㐀-鿿]/.test(p));
  return parts.join(cjk ? " " : ", ");
}

/** The authorized name entry: marked authorized (2010 <authorizedForm>, 2.0 status), else not marked alternative, else the first. */
function authorized(entries: XmlNode[]): XmlNode | undefined {
  const marked = (e: XmlNode) => !!kid(e, "authorizedForm") || e.attrs.status === "authorized" || e.attrs.preferredForm === "true";
  const alternative = (e: XmlNode) => !!kid(e, "alternativeForm") || e.attrs.status === "alternative";
  return entries.find(marked) ?? entries.find((e) => !alternative(e)) ?? entries[0];
}

/** The text of a date: its own text, else its standardDate. */
const dateText = (d: XmlNode | undefined): string => (d ? inline(d) || (d.attrs.standardDate ?? "").trim() : "");

/** existDates: one date, a range ("1868-1912", "1868-" when open), or several (dateSet), as written. */
function existDates(el: XmlNode): string {
  const one = (d: XmlNode): string => {
    if (d.name === "dateRange") {
      const f = dateText(kid(d, "fromDate")), t = dateText(kid(d, "toDate"));
      return f || t ? `${f}-${t}` : "";
    }
    if (d.name === "dateSet") return elements(d).map(one).filter(Boolean).join("; ");
    return d.name === "date" ? dateText(d) : "";
  };
  return elements(el).map(one).filter(Boolean).join("; ");
}

/** chronList and chronItem are camel case in EAC-CPF; blocks() reads the lower case names of EAD. */
function lowered(n: XmlNode): XmlNode {
  const name = n.name === "chronList" ? "chronlist" : n.name === "chronItem" ? "chronitem" : n.name;
  return { ...n, name, children: n.children.map((c) => (typeof c === "string" ? c : lowered(c))) };
}

const NOTHING: XmlNode = { name: "", ns: "", attrs: {}, children: [] };

function agentOf(b: Builder, desc: XmlNode): boolean {
  const identity = kid(desc, "identity");
  if (!identity) {
    b.drop("cpfDescription without <identity>");
    return false;
  }
  const entries = descendants(identity, "nameEntry");
  const entry = authorized(entries);
  const name = entry ? nameText(entry) : "";
  if (!name) {
    b.drop("cpfDescription without a name");
    return false;
  }
  const entityType = kid(identity, "entityType");
  const typeWord = squash(entityType?.attrs.value ?? (entityType ? inline(entityType) : "")).toLowerCase();
  const kind = KINDS[typeWord] ?? "";
  if (typeWord && !kind) b.drop(`entityType "${typeWord}" (the kind is left to the site's agent_kind)`);
  // Name forms other than the one used, and what hangs on them.
  entries.filter((e) => e !== entry).forEach(() => b.drop("nameEntry (another form of the name)"));
  descendants(identity, "useDates").forEach(() => b.drop("useDates"));
  if (kid(identity, "descriptiveNote")) b.drop("identity/descriptiveNote");
  descendants(identity, "otherEntityTypes").forEach(() => b.drop("otherEntityTypes"));

  // Identifier: the first http address among entityId / identityId, then the name's valueURI. Others are not carried.
  const ids = kids(identity, "entityId", "identityId").map((x) => inline(x));
  const uri = [...ids, entry?.attrs.valueURI ?? ""].find((x) => /^https?:\/\//i.test(x.trim())) ?? "";
  const unused = ids.filter((x) => x && x !== uri).length;
  if (unused) b.drop("entityId/identityId (not an http address, or a second one)", unused);

  let dates = "";
  const history: string[] = [];
  for (const c of elements(kid(desc, "description") ?? NOTHING)) {
    if (c.name === "existDates") {
      const t = existDates(c);
      if (!dates) dates = t;
      else if (t) b.drop("existDates (a second one)");
      if (kid(c, "descriptiveNote")) b.drop("existDates/descriptiveNote");
    } else if (c.name === "biogHist") history.push(...blocks(lowered(c), b));
    else b.drop(`description/${c.name}`);
  }
  for (const r of elements(kid(desc, "relations") ?? NOTHING)) b.drop(`relations/${r.name}`);
  for (const c of elements(desc)) if (!["identity", "description", "relations"].includes(c.name)) b.drop(`cpfDescription/${c.name}`);
  return b.agentRecord({ name, kind, dates, description: history.join("\n\n"), uri });
}

/** Read one EAC-CPF file. Returns the number of agents written. */
export function importEac(b: Builder, root: XmlNode): number {
  let n = 0;
  // Several records in one file, as this tool writes them for a site with many agents (eac.ts; not part of the standard).
  if (root.name === "eacCpfCollection") {
    for (const r of kids(root, "eac-cpf")) n += importEac(b, r);
    return n;
  }
  for (const c of elements(root)) {
    if (c.name === "control") {
      const agency = descendants(c, "agencyName")[0];
      if (agency && !b.agency) b.agency = inline(agency);
      b.drop("control (only the maintenance agency name is used)");
    } else if (c.name === "cpfDescription") n += agentOf(b, c) ? 1 : 0;
    else if (c.name === "multipleIdentities") for (const d of kids(c, "cpfDescription")) n += agentOf(b, d) ? 1 : 0;
    else b.drop(c.name);
  }
  if (!n) b.warn(`${b.source}: no agent could be read from the EAC-CPF file`);
  return n;
}
