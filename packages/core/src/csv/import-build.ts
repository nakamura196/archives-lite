// What the XML importers (import-ead.ts, import-marc.ts) share: the XML tree type, helpers to read it, and the
// Builder that collects records, agents, subjects and files and writes the CSV files that csvToExport reads.

import type { Level } from "../model.ts";
import { BUILTIN_ROLES } from "./site.ts";
import { FILE_COLUMNS, MULTI_SEPARATOR, RECORD_FIELD_COLUMNS, RECORD_OPTIONAL_COLUMNS, AGENT_COLUMNS, SUBJECT_COLUMNS } from "./format.ts";
import { stringifyCsv } from "./text.ts";
import { ROLE_ALIASES, type Target } from "./import-map.ts";

/** One element of a parsed XML file: local name, namespace URI, attributes by local name, children in document order. */
export interface XmlNode {
  name: string;
  ns: string;
  attrs: Record<string, string>;
  children: (XmlNode | string)[];
}

export interface ImportOptions {
  /** Site name for site.yml (default: the title of the first record). */
  name?: string;
  /** Holding institution for site.yml (default: the repository named in the EAD, else the name). */
  agency?: string;
  /** Language of the site, ja or en (default: ja when most of the text is CJK, else en). */
  language?: "ja" | "en";
}

export type ImportFormat = "ead2002" | "ead3" | "marcxml" | "eac-cpf";

export interface ImportResult {
  /** File name -> text. records.csv always; agents.csv, subjects.csv, files.csv only when there is something in them. */
  files: Record<string, string>;
  counts: { records: number; agents: number; subjects: number; files: number };
  /** Things that were changed on the way (a level that archives-lite does not have, a date that could not be read, ...). */
  warnings: string[];
  /** Elements that were read but have nowhere to go, with how often: this text is not in the CSV. */
  dropped: [string, number][];
  /** Elements whose text went into `notes` with a label because they have no column. */
  moved: [string, number][];
  /** `agents` is set for EAC-CPF files: the number of agents read from the file. */
  sources: { name: string; format: ImportFormat; records: number; agents?: number }[];
}

// ---- shared helpers on the tree

export const elements = (n: XmlNode): XmlNode[] => n.children.filter((c): c is XmlNode => typeof c !== "string");
export const kids = (n: XmlNode, ...names: string[]): XmlNode[] => elements(n).filter((c) => names.includes(c.name));
export const kid = (n: XmlNode, ...names: string[]): XmlNode | undefined => elements(n).find((c) => names.includes(c.name));
export function descendants(n: XmlNode, ...names: string[]): XmlNode[] {
  const out: XmlNode[] = [];
  const walk = (x: XmlNode) => elements(x).forEach((c) => (names.includes(c.name) && out.push(c), walk(c)));
  walk(n);
  return out;
}
export const squash = (s: string) => s.replace(/\s+/g, " ").trim();
/** Elements that link out: EAD 2002 extref/extptr, EAD3 ref/ptr (a 2002 ref/ptr has a target, not an href). */
const LINK_ELEMENTS = new Set(["extref", "extptr", "ref", "ptr"]);
/** The address of a link worth keeping in the text: http(s), or a bare host name ("example.org/page"), as real files have. */
const linkAddress = (href: string): string => {
  const h = href.trim();
  return /^https?:\/\//i.test(h) || /^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}(\/\S*)?$/i.test(h) ? h : "";
};
/** Text of an element with its markup removed (emph, lb, ...), white space collapsed. Links keep their address. */
export function inline(n: XmlNode, skip: string[] = []): string {
  let out = "";
  for (const c of n.children) {
    if (typeof c === "string") out += c;
    else if (skip.includes(c.name)) continue;
    else if (c.name === "lb") out += " ";
    else {
      const text = inline(c, skip);
      const href = LINK_ELEMENTS.has(c.name) ? linkAddress(c.attrs.href ?? "") : "";
      out += href && !text.includes(href) ? `${text} (${href})`.trim() : text;
    }
  }
  return squash(out);
}

/** Text blocks of a note: paragraphs, list items (one per line, "- "), chronology rows, table rows. Headings are not part of it. */
export function blocks(n: XmlNode, b: Builder): string[] {
  const out: string[] = [];
  let loose = "";
  const flush = () => {
    if (squash(loose)) out.push(squash(loose));
    loose = "";
  };
  for (const c of n.children) {
    if (typeof c === "string") {
      loose += c;
      continue;
    }
    switch (c.name) {
      case "head":
      case "thead":
        flush();
        b.drop(c.name);
        break;
      case "p":
        flush();
        if (inline(c)) out.push(inline(c));
        break;
      case "list": {
        flush();
        const lines = kids(c, "item", "defitem").map((x) => `- ${x.name === "item" ? inline(x) : [kid(x, "label"), kid(x, "item")].map((y) => (y ? inline(y) : "")).filter(Boolean).join(": ")}`);
        if (lines.length) out.push(lines.join("\n"));
        break;
      }
      case "chronlist": {
        flush();
        const rows = descendants(c, "chronitem").map((r) => {
          const date = elements(r).filter((x) => x.name === "date" || x.name === "datesingle" || x.name === "daterange").map((x) => inline(x)).join(", ");
          const events = descendants(r, "event").map((x) => inline(x)).join("; ");
          return `${date}${date && events ? ": " : ""}${events}`;
        });
        if (rows.length) out.push(rows.join("\n"));
        break;
      }
      case "table": {
        flush();
        const rows = descendants(c, "row").map((r) => kids(r, "entry").map((x) => inline(x)).join(" | "));
        if (rows.length) out.push(rows.join("\n"));
        break;
      }
      case "address": {
        flush();
        const t = kids(c, "addressline").map((x) => inline(x)).filter(Boolean).join(", ");
        if (t) out.push(t);
        break;
      }
      case "blockquote":
      case "note":
      case "descriptivenote":
      case "div":
        flush();
        out.push(...blocks(c, b));
        break;
      default:
        // Inline markup (emph, ref, lb, ...) stays in the running text; an element with block children is read as blocks.
        if (elements(c).some((x) => ["p", "list", "chronlist", "table"].includes(x.name))) {
          flush();
          out.push(...blocks(c, b));
        } else loose += c.name === "lb" ? " " : inline(c);
    }
  }
  flush();
  return out;
}

// ---- the builder: rows, agents, subjects, files, and the accounting of what was moved or left out

/** Columns a text may be written to: the ones records.csv has (a column that is not there makes the text go to `notes`). */
const TEXT_COLUMNS = new Set<string>([...RECORD_FIELD_COLUMNS, ...RECORD_OPTIONAL_COLUMNS]);

export interface Rec {
  n: number;
  parent: Rec | null;
  level: Level;
  identifier: string;
  title: string;
  date: string;
  begins: string;
  ends: string;
  extents: string[];
  fields: Map<string, string>;
  links: Map<string, string[]>;
  subjects: string[];
  published: boolean;
  files: { kind: "image" | "iiif_info" | "iiif_manifest"; value: string; title: string }[];
}

interface AgentRow { name: string; kind: string; dates: string; description: string; authority_uri: string }
interface SubjectRow { term: string; scheme: string; authority_uri: string }

const bump = (m: Map<string, number>, k: string, by = 1) => m.set(k, (m.get(k) ?? 0) + by);
/** A value of a cell that holds ";"-separated values must not contain ";". */
export const noSep = (s: string) => s.split(MULTI_SEPARATOR).map((x) => x.trim()).filter(Boolean).join(", ");
export const isHttp = (s: string) => /^https?:\/\//i.test(s.trim());

/** What an address is, from its form: an IIIF info.json, an IIIF manifest (".../manifest.json", ".../manifests/<id>"), an image or PDF, or null. */
export function fileKind(url: string): Rec["files"][number]["kind"] | null {
  const path = url.trim().replace(/[?#].*$/, "");
  if (!isHttp(path)) return null;
  if (/\/info\.json$/i.test(path)) return "iiif_info";
  if (/\/manifest(\.json)?$/i.test(path) || /\/manifests\/[^/]+$/i.test(path)) return "iiif_manifest";
  return /\.(jpe?g|png|gif|webp|tiff?|pdf)$/i.test(path) ? "image" : null;
}

export class Builder {
  records: Rec[] = [];
  agents = new Map<string, AgentRow>();
  subjects = new Map<string, SubjectRow>();
  /** Roles besides creator, subject, source: name -> label. */
  roles = new Map<string, string>();
  readonly droppedCount = new Map<string, number>();
  readonly movedCount = new Map<string, number>();
  private warned = new Map<string, number>();
  /** Repository name found in the EAD or MARC (for site.yml). */
  agency = "";
  siteTitle = "";
  source = "";

  /** Count an element whose content is not carried over. */
  drop(what: string, n = 1) {
    bump(this.droppedCount, what, n);
  }
  warn(message: string) {
    bump(this.warned, message);
  }
  get warnings(): string[] {
    return [...this.warned].map(([m, n]) => (n > 1 ? `${m} (${n} times)` : m));
  }

  newRecord(parent: Rec | null, level: Level): Rec {
    const r: Rec = {
      n: this.records.length + 1, parent, level, identifier: "", title: "", date: "", begins: "", ends: "", extents: [],
      fields: new Map(), links: new Map(), subjects: [], published: true, files: [],
    };
    this.records.push(r);
    return r;
  }

  /**
   * Add text to a column. A column that records.csv does not have sends the text to `notes`, as "Label: text";
   * `from` names the element for the count of what was moved.
   */
  text(r: Rec, target: Target, value: string, from: string) {
    const v = value.trim();
    if (!v) return;
    const own = TEXT_COLUMNS.has(target.column);
    const col = own ? target.column : "notes";
    if (!own) bump(this.movedCount, `${from} -> notes (no column "${target.column}")`);
    const body = target.label && (!own || target.keepLabel || col === "notes") ? `${target.label}: ${v}` : v;
    const old = r.fields.get(col);
    r.fields.set(col, old ? `${old}\n\n${body}` : body);
  }

  /** Link an agent (by name) to a record in a role. Roles other than creator/subject/source become columns declared in site.yml. */
  agent(r: Rec, role: string, name: string, kind: string, dates = "", uri = "") {
    const n = noSep(squash(name));
    if (!n) return;
    const known = this.agents.get(n);
    if (!known) this.agents.set(n, { name: n, kind, dates, description: "", authority_uri: isHttp(uri) ? uri.trim() : "" });
    else {
      known.kind ||= kind;
      known.dates ||= dates;
      if (!known.authority_uri && isHttp(uri)) known.authority_uri = uri.trim();
    }
    const list = r.links.get(role) ?? [];
    if (!list.includes(n)) r.links.set(role, [...list, n]);
  }

  /**
   * An agent described by an authority record (EAC-CPF), not linked to a record. The same name as one already read
   * (from an EAD or another EAC-CPF file) is the same agent: empty cells are filled, a cell that has a value is kept.
   */
  agentRecord(a: { name: string; kind: string; dates: string; description: string; uri: string }): boolean {
    const n = noSep(squash(a.name));
    if (!n) return false;
    const known = this.agents.get(n);
    if (!known) this.agents.set(n, { name: n, kind: a.kind, dates: a.dates, description: a.description, authority_uri: isHttp(a.uri) ? a.uri.trim() : "" });
    else {
      known.kind ||= a.kind;
      known.dates ||= a.dates;
      known.description ||= a.description;
      if (!known.authority_uri && isHttp(a.uri)) known.authority_uri = a.uri.trim();
    }
    return true;
  }

  subject(r: Rec, term: string, scheme = "", uri = "") {
    const t = noSep(squash(term));
    if (!t) return;
    const known = this.subjects.get(t);
    if (!known) this.subjects.set(t, { term: t, scheme: squash(scheme), authority_uri: isHttp(uri) ? uri.trim() : "" });
    else {
      known.scheme ||= squash(scheme);
      if (!known.authority_uri && isHttp(uri)) known.authority_uri = uri.trim();
    }
    if (!r.subjects.includes(t)) r.subjects.push(t);
  }

  /** The role column for a relator word ("creator", "former owner", "photographer", "cre"); anything unusable is subject. */
  role(raw: string, fallback: string): string {
    const w = squash(raw).toLowerCase().replace(/[.,;:]+$/, "");
    if (!w) return fallback;
    const alias = ROLE_ALIASES[w];
    if (alias) return alias;
    const slug = w.replace(/[\s-]+/g, "_").replace(/[^a-z0-9_]/g, "");
    if (!/^[a-z][a-z0-9_]*$/.test(slug) || slug.length > 40) {
      this.drop(`role "${w}" (not usable as a column name; linked as ${fallback})`);
      return fallback;
    }
    if (!(BUILTIN_ROLES as readonly string[]).includes(slug)) this.roles.set(slug, w);
    return slug;
  }

  addFile(r: Rec, href: string, title: string, from: string): void {
    const url = href.trim();
    if (!isHttp(url)) {
      bump(this.movedCount, `${from} (not an http(s) address) -> notes`);
      this.text(r, { column: "notes", label: "Digital object" }, `${title ? title + " " : ""}${url}`.trim(), from);
      return;
    }
    const kind = fileKind(url);
    if (kind) r.files.push({ kind, value: url, title });
    else {
      bump(this.movedCount, `${from} (not an image or IIIF address) -> notes`);
      this.text(r, { column: "notes", label: "Digital object" }, `${title ? title + " " : ""}${url}`.trim(), from);
    }
  }

  /** Write the CSV files. */
  finish(opts: ImportOptions, sources: ImportResult["sources"]): ImportResult {
    // Record keys: the identifier when it is unique, else n<seq>.
    const count = new Map<string, number>();
    for (const r of this.records) if (r.identifier) bump(count, r.identifier);
    const taken = new Set<string>();
    const keyOf = new Map<Rec, string>();
    for (const r of this.records) if (r.identifier && count.get(r.identifier) === 1 && !r.identifier.includes(MULTI_SEPARATOR) && !/^n\d+$/.test(r.identifier)) {
      keyOf.set(r, r.identifier);
      taken.add(r.identifier);
    }
    for (const r of this.records) if (!keyOf.has(r)) {
      let k = `n${r.n}`;
      while (taken.has(k)) k += "_";
      keyOf.set(r, k);
      taken.add(k);
    }

    const roleCols = [...BUILTIN_ROLES.filter((x) => this.records.some((r) => r.links.has(x))), ...this.roles.keys()];
    const optional = RECORD_OPTIONAL_COLUMNS.filter((c) => this.records.some((r) => r.fields.has(c)));
    const anyHidden = this.records.some((r) => !r.published);
    const header = [...RECORD_FIELD_COLUMNS, ...optional, ...roleCols, "subjects", ...(anyHidden ? ["published"] : [])];
    const rows = this.records.map((r) => {
      const cell: Record<string, string> = {
        id: keyOf.get(r)!, parent_id: r.parent ? keyOf.get(r.parent)! : "", level: r.level, identifier: r.identifier, title: r.title,
        date: r.date, date_begin: r.begins, date_end: r.ends, extent: r.extents.map((e) => e.replace(/;/g, ",")).join(MULTI_SEPARATOR),
        subjects: r.subjects.join(MULTI_SEPARATOR), published: r.published ? "1" : "0",
      };
      for (const [k, v] of r.fields) cell[k] = v;
      for (const role of roleCols) cell[role] = (r.links.get(role) ?? []).join(MULTI_SEPARATOR);
      return header.map((h) => cell[h] ?? "");
    });
    const files: Record<string, string> = { "records.csv": stringifyCsv([header, ...rows]) };
    if (this.agents.size) {
      files["agents.csv"] = stringifyCsv([[...AGENT_COLUMNS], ...[...this.agents.values()].map((a) => ["", a.name, a.kind, a.dates, a.description, a.authority_uri])]);
    }
    if (this.subjects.size) {
      files["subjects.csv"] = stringifyCsv([[...SUBJECT_COLUMNS], ...[...this.subjects.values()].map((s) => ["", s.term, s.scheme, s.authority_uri])]);
    }
    const fileRows = this.records.flatMap((r) => r.files.map((f) => FILE_COLUMNS.map((c) => (c === "record_id" ? keyOf.get(r)! : c === f.kind ? f.value : c === "title" ? f.title : ""))));
    if (fileRows.length) files["files.csv"] = stringifyCsv([[...FILE_COLUMNS], ...fileRows]);

    // site.yml
    const sample = this.records.slice(0, 200).map((r) => r.title + (r.fields.get("scope_content") ?? "")).join("") +
      (this.records.length ? "" : [...this.agents.values()].slice(0, 200).map((a) => a.name + a.description).join("")); // only agents (EAC-CPF)
    const cjk = (sample.match(/[぀-ヿ㐀-鿿]/g) ?? []).length;
    const language = opts.language ?? (sample.length && cjk / sample.length > 0.3 ? "ja" : "en");
    const name = opts.name ?? (this.siteTitle || this.records[0]?.title || "Imported archive");
    const q = (s: string) => JSON.stringify(squash(s));
    const yml = [`name: ${q(name)}`, `agency: ${q(opts.agency ?? (this.agency || name))}`, `language: ${language}`];
    if (this.roles.size) yml.push("roles:", ...[...this.roles].map(([k, v]) => `  ${k}: ${q(`${v} / ${v}`)}`));
    files["site.yml"] = yml.join("\n") + "\n";

    return {
      files,
      counts: { records: this.records.length, agents: this.agents.size, subjects: this.subjects.size, files: fileRows.length },
      warnings: this.warnings,
      dropped: [...this.droppedCount].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])),
      moved: [...this.movedCount].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])),
      sources,
    };
  }
}
