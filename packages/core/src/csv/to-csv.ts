// export.json -> records.csv (+ agents.csv, subjects.csv, files.csv, site.yml): the reverse of csvToExport.
// The editor app and the ArchivesSpace importer can write the same CSV through this, so every site is built
// one way: CSV -> csvToExport -> export.json -> apps/public.

import { childrenMap, type ArchivalRecord } from "../model.ts";
import { BUILTIN_ROLES } from "./site.ts";
import { AGENT_COLUMNS, FILE_COLUMNS, MULTI_SEPARATOR, RECORD_FIELD_COLUMNS, RECORD_OPTIONAL_COLUMNS, RECORD_TAIL_COLUMNS, SUBJECT_COLUMNS, type ExportDigitalObject, type PublicExport } from "./format.ts";
import { stringifyCsv } from "./text.ts";

export interface CsvFiles {
  "records.csv": string;
  "agents.csv"?: string;
  "subjects.csv"?: string;
  "files.csv"?: string;
  "site.yml": string;
}

export interface ToCsvOptions {
  /** Prefix of r2_key that is the images folder (dropped from the image cell). Default "images/". */
  localKeyPrefix?: string;
}

const yamlString = (s: string) => (/^[\w./:-]*$/.test(s) && s !== "" ? s : JSON.stringify(s));

/**
 * Write the CSV files for an export. The `id` column is the record's identifier when that is unique in the
 * export (a call number), else its number; agents and subjects are referred to by name / term, or by an
 * id ("a<n>", "s<n>") where two share a name. A cell holds several values separated by ";", so a value
 * containing ";" cannot be written; such values are reported in `problems`.
 */
export function exportToCsv(data: PublicExport, opts: ToCsvOptions = {}): { files: CsvFiles; problems: string[] } {
  const prefix = opts.localKeyPrefix ?? "images/";
  const problems: string[] = [];
  const multi = (vals: string[], what: string) => {
    for (const v of vals) if (v.includes(MULTI_SEPARATOR)) problems.push(`${what}: "${v}" contains "${MULTI_SEPARATOR}" and will be split when read back`);
    return vals.join(MULTI_SEPARATOR);
  };

  // Record keys: identifier when unique and not clashing with another record's number, else the number.
  const idCount = new Map<string, number>();
  for (const r of data.records) if (r.identifier?.trim()) idCount.set(r.identifier.trim(), (idCount.get(r.identifier.trim()) ?? 0) + 1);
  const numbers = new Set(data.records.map((r) => String(r.id)));
  const keyOf = new Map<number, string>();
  for (const r of data.records) {
    const ident = r.identifier?.trim();
    const useIdent = ident && idCount.get(ident) === 1 && !(numbers.has(ident) && ident !== String(r.id)) && !ident.includes(MULTI_SEPARATOR);
    keyOf.set(r.id, useIdent ? ident! : String(r.id));
  }

  const agentNameCount = new Map<string, number>();
  for (const a of data.agents) agentNameCount.set(a.name, (agentNameCount.get(a.name) ?? 0) + 1);
  const agentRef = new Map(data.agents.map((a) => [a.id, agentNameCount.get(a.name) === 1 && !a.name.includes(MULTI_SEPARATOR) ? a.name : `a${a.id}`]));
  const termCount = new Map<string, number>();
  for (const s of data.subjects) termCount.set(s.term, (termCount.get(s.term) ?? 0) + 1);
  const subjectRef = new Map(data.subjects.map((s) => [s.id, termCount.get(s.term) === 1 && !s.term.includes(MULTI_SEPARATOR) ? s.term : `s${s.id}`]));

  // Role columns: built-in ones that are used, plus any other role in the data, in first-seen order.
  const roles = [...new Set(data.recordAgents.map((l) => l.role))];
  const roleCols = [...BUILTIN_ROLES.filter((r) => roles.includes(r)), ...roles.filter((r) => !(BUILTIN_ROLES as readonly string[]).includes(r))];

  const links = new Map<number, { role: string; ref: string }[]>();
  for (const l of data.recordAgents) {
    const ref = agentRef.get(l.agent_id);
    if (ref) links.set(l.record_id, [...(links.get(l.record_id) ?? []), { role: l.role, ref }]);
  }
  const subs = new Map<number, string[]>();
  for (const l of data.recordSubjects) {
    const ref = subjectRef.get(l.subject_id);
    if (ref) subs.set(l.record_id, [...(subs.get(l.record_id) ?? []), ref]);
  }
  const filesOf = new Map<number, ExportDigitalObject[]>();
  for (const d of [...data.digitalObjects].sort((a, b) => a.position - b.position || a.id - b.id)) filesOf.set(d.record_id, [...(filesOf.get(d.record_id) ?? []), d]);

  /** Which column a file goes to, and the value. */
  const fileCell = (d: ExportDigitalObject): { col: "image" | "iiif_info" | "iiif_manifest"; value: string } | null => {
    if (d.iiif_manifest && d.url) return { col: "iiif_manifest", value: d.url };
    if (d.iiif_service) return { col: "iiif_info", value: `${d.iiif_service}/info.json` };
    if (d.r2_key) return { col: "image", value: d.r2_key.startsWith(prefix) ? d.r2_key.slice(prefix.length) : d.r2_key };
    if (d.url) return { col: "image", value: d.url };
    return null;
  };

  // Records in tree order, so that a parent always comes before its children and siblings keep their order.
  const kids = childrenMap(data.records);
  const ordered: ArchivalRecord[] = [];
  const walk = (list: ArchivalRecord[]) => list.forEach((r) => (ordered.push(r), walk(kids.get(r.id) ?? [])));
  const ids = new Set(data.records.map((r) => r.id));
  walk(data.records.filter((r) => r.parent_id == null || !ids.has(r.parent_id)).sort((a, b) => a.position - b.position || a.id - b.id));

  // Optional columns only when some record has a value (a D1 export never has them).
  const optCols = RECORD_OPTIONAL_COLUMNS.filter((c) => data.records.some((r) => r[c] != null && r[c] !== ""));
  const header = [...RECORD_FIELD_COLUMNS, ...optCols, ...roleCols, ...RECORD_TAIL_COLUMNS];
  const fileRows: string[][] = [];
  const recordRows = ordered.map((r) => {
    const files = filesOf.get(r.id) ?? [];
    // A record's files go to files.csv when any has a title or a second link; otherwise into the record's cells.
    const toFilesCsv = files.some((d) => d.title?.trim() || (d.r2_key && d.url));
    const cells: Record<string, string[]> = { image: [], iiif_info: [], iiif_manifest: [] };
    for (const d of files) {
      const c = fileCell(d);
      if (!c) continue;
      if (toFilesCsv) {
        fileRows.push(FILE_COLUMNS.map((k) => (k === "record_id" ? keyOf.get(r.id)! : k === c.col ? c.value : k === "title" ? d.title ?? "" : k === "url" ? (d.r2_key ? d.url ?? "" : "") : "")));
      } else cells[c.col].push(c.value);
    }
    const own = links.get(r.id) ?? [];
    const v: Record<string, string> = {
      id: keyOf.get(r.id)!,
      parent_id: r.parent_id != null && keyOf.has(r.parent_id) ? keyOf.get(r.parent_id)! : "",
      date: r.date_expression ?? "",
      // Several ranges go back as ";"-separated bounds, the n-th begin with the n-th end.
      ...(r.dates ? { date_begin: r.dates.map((d) => d.begin ?? "").join(MULTI_SEPARATOR), date_end: r.dates.map((d) => d.end ?? "").join(MULTI_SEPARATOR) } : {}),
      subjects: multi(subs.get(r.id) ?? [], `record ${r.id} subjects`),
      image: multi(cells.image, `record ${r.id} image`),
      iiif_info: cells.iiif_info.join(MULTI_SEPARATOR),
      iiif_manifest: cells.iiif_manifest.join(MULTI_SEPARATOR),
      published: String(r.published),
    };
    for (const role of roleCols) v[role] = own.filter((l) => l.role === role).map((l) => l.ref).join(MULTI_SEPARATOR);
    return header.map((h) => (h in v ? v[h] : String((r as unknown as Record<string, unknown>)[h] ?? "")));
  });

  const files: CsvFiles = { "records.csv": stringifyCsv([header, ...recordRows]), "site.yml": "" };
  // sort_name is written only when some agent (subject) has one.
  const agentSort = data.agents.some((a) => a.sort_name);
  const subjectSort = data.subjects.some((s) => s.sort_name);
  if (data.agents.length) {
    files["agents.csv"] = stringifyCsv([
      [...AGENT_COLUMNS, ...(agentSort ? ["sort_name"] : [])],
      ...data.agents.map((a) => [agentRef.get(a.id) === a.name ? "" : agentRef.get(a.id)!, a.name, a.kind, a.dates ?? "", a.description ?? "", a.authority_uri ?? "", ...(agentSort ? [a.sort_name ?? ""] : [])]),
    ]);
  }
  if (data.subjects.length) {
    files["subjects.csv"] = stringifyCsv([
      [...SUBJECT_COLUMNS, ...(subjectSort ? ["sort_name"] : [])],
      ...data.subjects.map((s) => [subjectRef.get(s.id) === s.term ? "" : subjectRef.get(s.id)!, s.term, s.scheme ?? "", s.authority_uri ?? "", ...(subjectSort ? [s.sort_name ?? ""] : [])]),
    ]);
  }
  if (fileRows.length) files["files.csv"] = stringifyCsv([[...FILE_COLUMNS], ...fileRows]);

  // site.yml from the export's site block, or from its repository.
  const site = data.site;
  const repo = data.repositories[0];
  const extraRoles = roleCols.filter((r) => !(BUILTIN_ROLES as readonly string[]).includes(r));
  const y = [
    `name: ${yamlString(site?.name ?? repo?.name ?? "Archives")}`,
    `agency: ${yamlString(site?.agency ?? repo?.name ?? "Archives")}`,
    `repository_code: ${yamlString(repo?.code ?? "main")}`,
    `language: ${site?.language ?? "ja"}`,
    `base: ${yamlString(site?.base ?? "/")}`,
    ...(site?.url ? [`url: ${yamlString(site.url)}`] : []),
    `theme: ${site?.theme ?? "ldas"}`,
    ...(extraRoles.length
      ? ["roles:", ...extraRoles.map((r) => {
          const l = site?.roleLabels?.[r];
          return `  ${r}: ${yamlString(l ? `${l.en} / ${l.ja}` : r)}`;
        })]
      : []),
  ];
  files["site.yml"] = y.join("\n") + "\n";
  if (data.repositories.length > 1) problems.push(`the export has ${data.repositories.length} repositories; the CSV carries one (agency in site.yml)`);
  return { files, problems };
}
