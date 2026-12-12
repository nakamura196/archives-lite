// EAD (2002 and EAD3) and MARCXML -> the CSV files that csvToExport reads (records.csv, agents.csv, subjects.csv,
// files.csv, site.yml). Pure: it works on an XML tree that the caller has parsed (scripts/lib/xml.mjs), so it has
// no file access, no XML parser and no network. The element -> column tables are in import-map.ts.

import { Builder, kid, type ImportFormat, type ImportOptions, type ImportResult, type XmlNode } from "./import-build.ts";
import { importEad } from "./import-ead.ts";
import { importMarc } from "./import-marc.ts";

export type { ImportFormat, ImportOptions, ImportResult, XmlNode } from "./import-build.ts";

const EAD3_NS = "http://ead3.archivists.org/schema/";
const MARC_NS = "http://www.loc.gov/MARC21/slim";

/** What an XML root is: EAD 2002, EAD3, MARCXML, or null. */
export function detectFormat(root: XmlNode): ImportFormat | null {
  if (root.name === "ead") return root.ns === EAD3_NS ? "ead3" : "ead2002";
  if ((root.name === "collection" || root.name === "record") && (root.ns === MARC_NS || kid(root, "record", "leader", "datafield"))) return "marcxml";
  return null;
}

/**
 * Convert parsed XML documents (all of one format or mixed) into one set of CSV files. Each EAD file becomes one
 * top-level record with its components below it; each MARC record becomes one top-level record.
 * Throws an Error when a document is neither EAD nor MARCXML.
 */
export function importXml(docs: { name: string; root: XmlNode }[], opts: ImportOptions = {}): ImportResult {
  const b = new Builder();
  const sources: ImportResult["sources"] = [];
  for (const d of docs) {
    const format = detectFormat(d.root);
    if (!format) {
      const what = d.root.name === "mets" || d.root.name === "modsCollection" || d.root.name === "mods" ? ` (${d.root.name}: METS and MODS are not read)` : "";
      throw new Error(`${d.name}: not EAD or MARCXML: the root element is <${d.root.name}>${d.root.ns ? ` in ${d.root.ns}` : ""}${what}`);
    }
    b.source = d.name;
    const before = b.records.length;
    if (format === "marcxml") importMarc(b, d.root);
    else importEad(b, d.root);
    sources.push({ name: d.name, format, records: b.records.length - before });
  }
  return b.finish(opts, sources);
}
