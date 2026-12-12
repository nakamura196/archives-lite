// EAD (2002 and EAD3) and MARCXML -> the CSV files that csvToExport reads (records.csv, agents.csv, subjects.csv,
// files.csv, site.yml). Pure: it works on an XML tree that the caller has parsed (scripts/lib/xml.mjs), so it has
// no file access, no XML parser and no network. The element -> column tables are in import-map.ts.

import { Builder, kid, type ImportFormat, type ImportOptions, type ImportResult, type XmlNode } from "./import-build.ts";
import { importEac, isEac } from "./import-eac.ts";
import { importEad } from "./import-ead.ts";
import { importMarc } from "./import-marc.ts";

export type { ImportFormat, ImportOptions, ImportResult, XmlNode } from "./import-build.ts";

const EAD3_NS = "http://ead3.archivists.org/schema/";
const MARC_NS = "http://www.loc.gov/MARC21/slim";

/** What an XML root is: EAD 2002, EAD3, MARCXML, EAC-CPF (2010 or 2.0), or null. */
export function detectFormat(root: XmlNode): ImportFormat | null {
  if (isEac(root)) return "eac-cpf";
  if (root.name === "ead") return root.ns === EAD3_NS ? "ead3" : "ead2002";
  if ((root.name === "collection" || root.name === "record") && (root.ns === MARC_NS || kid(root, "record", "leader", "datafield"))) return "marcxml";
  return null;
}

/**
 * Convert parsed XML documents (all of one format or mixed) into one set of CSV files. Each EAD file becomes one
 * top-level record with its components below it; each MARC record becomes one top-level record; each EAC-CPF
 * description becomes one row of agents.csv. Throws an Error when a document is none of these.
 */
export function importXml(docs: { name: string; root: XmlNode }[], opts: ImportOptions = {}): ImportResult {
  const b = new Builder();
  const sources: ImportResult["sources"] = [];
  for (const d of docs) {
    const format = detectFormat(d.root);
    if (!format) {
      const what = d.root.name === "mets" || d.root.name === "modsCollection" || d.root.name === "mods" ? ` (${d.root.name}: METS and MODS are not read)` : "";
      throw new Error(`${d.name}: not EAD, EAC-CPF or MARCXML: the root element is <${d.root.name}>${d.root.ns ? ` in ${d.root.ns}` : ""}${what}`);
    }
    b.source = d.name;
    const before = b.records.length;
    let agents: number | undefined;
    if (format === "marcxml") agents = importMarc(b, d.root) || undefined;
    else if (format === "eac-cpf") agents = importEac(b, d.root);
    else importEad(b, d.root);
    sources.push({ name: d.name, format, records: b.records.length - before, ...(agents === undefined ? {} : { agents }) });
  }
  // The site shows an agent only when a record names it (creator, subject, ...), so agents from authority files alone stay hidden.
  if (sources.some((x) => x.agents)) {
    const linked = new Set(b.records.flatMap((r) => [...r.links.values()].flat()));
    const alone = [...b.agents.keys()].filter((n) => !linked.has(n)).length;
    if (alone) b.warn(`${alone} agents are not named by any record, so the site will not show them until a record names them in a role column (creator, subject, ...)`);
  }
  return b.finish(opts, sources);
}
