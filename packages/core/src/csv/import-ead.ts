// EAD 2002 and EAD3 -> records (see import-xml.ts). One <ead> file is one top-level record (the archdesc) with
// its components (<c>, <c01>..<c12>) below it. Which element goes to which column is in import-map.ts.

import type { Level } from "../model.ts";
import { normaliseDatePart } from "../dates.ts";
import { blocks, descendants, elements, fileKind, inline, isHttp, kid, kids, noSep, squash, type Builder, type Rec, type XmlNode } from "./import-build.ts";
import {
  CONTAINER_TARGET, EAD_LEVELS, EAD_NAME_ELEMENTS, EAD_PROCESSINFO_TYPES, EAD_SUBJECT_ELEMENTS, EAD_TEXT_ELEMENTS, OTHERLEVEL_WORDS, PHYSDESC_TEXT,
} from "./import-map.ts";
import { bibliographyNote, indexNote } from "./import-lists.ts";

const isComponent = (n: XmlNode) => n.name === "c" || /^c(0[1-9]|1[0-2])$/.test(n.name);
/** The components directly below an archdesc or component: its own <c> and those in a <dsc>. */
const componentsOf = (el: XmlNode): XmlNode[] => [...elements(el).filter(isComponent), ...kids(el, "dsc").flatMap((d) => elements(d).filter(isComponent))];

// ---- levels

function mapLevel(b: Builder, el: XmlNode, hasChildren: boolean, isRoot: boolean): Level {
  const raw = (el.attrs.level ?? "").trim().toLowerCase();
  const other = squash(el.attrs.otherlevel ?? "").toLowerCase();
  const byPosition = (): Level => (isRoot ? "collection" : hasChildren ? "series" : "file");
  const direct = raw && Object.hasOwn(EAD_LEVELS, raw) ? EAD_LEVELS[raw] : undefined;
  if (direct) {
    if (direct !== raw) b.warn(`level "${raw}" is not a level of archives-lite; read as "${direct}"`);
    return direct as Level;
  }
  if (!raw) {
    const l = byPosition();
    b.warn(`a ${isRoot ? "archdesc" : "component"} has no level; read as "${l}" from its position`);
    return l;
  }
  // otherlevel="..." or an unknown word: a word that names a level, else by position.
  const word = (raw === "otherlevel" ? other : raw).split(/[^a-z]+/).find((w) => Object.hasOwn(OTHERLEVEL_WORDS, w));
  const l = (word ? OTHERLEVEL_WORDS[word] : byPosition()) as Level;
  b.warn(`level "${raw === "otherlevel" ? `otherlevel ${other}`.trim() : raw}" is not a level of archives-lite; read as "${l}"${word ? "" : " from its position"}`);
  return l;
}

// ---- dates

interface DateItem { text: string; begin: string | null; end: string | null; bulk: boolean }

/** A date part (YYYY, YYYY-MM, YYYY-MM-DD, YYYYMMDD, with a time after it) as ISO, or null. */
export function datePart(s: string): string | null {
  const m = /^(\d{4}(?:-\d{2}(?:-\d{2})?)?|\d{8})(?!\d)/.exec(s.trim());
  return m ? normaliseDatePart(m[1]) : null;
}
/** The normal="..." form: "1900", "1900/1950", "19000101/19501231", and the common "1900-1950". */
function parseNormal(s: string): { begin: string | null; end: string | null } | null {
  const x = s.replace(/\s/g, "");
  const hy = /^(\d{4})-(\d{4})$/.exec(x);
  const r = hy ? { begin: hy[1], end: hy[2] } : (() => {
    const p = x.split("/");
    if (p.length === 1) return { begin: datePart(p[0]), end: datePart(p[0]) };
    return p.length === 2 ? { begin: datePart(p[0]), end: datePart(p[1]) } : null;
  })();
  return r && (r.begin || r.end) ? r : null;
}
/** Bounds read from the display text when there is no normal: only a year, a year range, or an ISO date. */
export function guessFromText(text: string): { begin: string | null; end: string | null } | null {
  const t = text.trim();
  const range = /^(\d{4})\s*[-–—~〜]\s*(\d{4})$/.exec(t);
  if (range) return { begin: range[1], end: range[2] };
  if (/^\d{4}(-\d{2}(-\d{2})?)?$/.test(t)) return { begin: datePart(t), end: datePart(t) };
  return null;
}

function unitdate(b: Builder, el: XmlNode): DateItem {
  const text = inline(el);
  const normal = el.attrs.normal ? parseNormal(el.attrs.normal) : null;
  let r = normal;
  if (!r) {
    r = guessFromText(text);
    if (r) b.warn(`date bounds were read from the date text because the unitdate has no usable normal attribute`);
    else if (text) b.warn(`a date has no machine-readable form (no normal attribute, not a plain year); its text is kept in "date" only`);
  }
  return { text, begin: r?.begin ?? null, end: r?.end ?? null, bulk: (el.attrs.type ?? el.attrs.unitdatetype ?? "").toLowerCase() === "bulk" };
}

/** EAD3 <unitdatestructured>: datesingle, daterange (fromdate, todate), dateset. */
function structuredDates(b: Builder, el: XmlNode): DateItem[] {
  const bulk = (el.attrs.unitdatetype ?? "").toLowerCase() === "bulk";
  const one = (c: XmlNode): DateItem[] => {
    if (c.name === "dateset") return elements(c).flatMap(one);
    if (c.name === "datesingle") {
      const v = datePart(c.attrs.standarddate ?? "") ?? datePart(inline(c));
      return [{ text: inline(c), begin: v, end: v, bulk }];
    }
    if (c.name === "daterange") {
      const f = kid(c, "fromdate"), t = kid(c, "todate");
      const part = (n?: XmlNode) => (n ? datePart(n.attrs.standarddate ?? "") ?? datePart(inline(n)) : null);
      return [{ text: [f, t].map((n) => (n ? inline(n) : "")).filter(Boolean).join("-"), begin: part(f), end: part(t), bulk }];
    }
    return [];
  };
  const items = elements(el).flatMap(one);
  if (items.some((i) => !i.begin && !i.end)) b.warn(`a structured date has no standarddate; its text is kept in "date" only`);
  return items;
}

const unique = <T,>(xs: T[]) => [...new Set(xs)];

function applyDates(b: Builder, r: Rec, items: DateItem[]) {
  const inclusive = items.filter((i) => !i.bulk);
  const bulk = unique(items.filter((i) => i.bulk).map((i) => i.text).filter(Boolean));
  let expression = unique(inclusive.map((i) => i.text).filter(Boolean)).join("; ");
  if (bulk.length) expression += `${expression ? " " : ""}(bulk: ${bulk.join("; ")})`;
  r.date = expression;
  const seen = new Set<string>();
  const ranges = inclusive.filter((i) => (i.begin || i.end) && !seen.has(`${i.begin}/${i.end}`) && seen.add(`${i.begin}/${i.end}`));
  const ok = ranges.filter((i) => {
    const reversed = !!(i.begin && i.end && i.begin.slice(0, i.end.length) > i.end);
    if (reversed) b.warn(`a date range ends before it begins; its bounds were left out (the text is kept)`);
    return !reversed;
  });
  if (!ok.length) return;
  const begins = ok.map((i) => i.begin ?? "");
  const ends = ok.map((i) => i.end ?? "");
  r.begins = begins.join(";");
  r.ends = ends.every((e) => !e) ? "" : ends.join(";");
}

// ---- names, subjects, places

/** `separator` joins the parts of an EAD3 name or heading: ", " in a name, " -- " between the subdivisions of a subject. */
function nameOf(el: XmlNode, separator = ", "): { name: string; dates: string; uri: string } {
  const parts = kids(el, "part");
  const isDates = (p: XmlNode) => /^dates?$/i.test(p.attrs.localtype ?? "");
  const name = parts.length ? parts.filter((p) => !isDates(p)).map((p) => inline(p)).filter(Boolean).join(separator) : inline(el, ["geographiccoordinates", "authfilenumber"]);
  return { name, dates: parts.filter(isDates).map((p) => inline(p)).join(", "), uri: el.attrs.identifier || el.attrs.authfilenumber || "" };
}

function controlaccess(b: Builder, r: Rec, el: XmlNode): void {
  for (const c of elements(el)) {
    if (Object.hasOwn(EAD_NAME_ELEMENTS, c.name)) {
      const n = nameOf(c);
      b.agent(r, b.role(c.attrs.relator ?? c.attrs.role ?? "", "subject"), n.name, EAD_NAME_ELEMENTS[c.name], n.dates, n.uri);
    } else if (c.name === "geogname") {
      const n = nameOf(c, " -- ");
      const xy = descendants(c, "geographiccoordinates").map((g) => /^\s*(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)\s*$/.exec(inline(g))).find(Boolean);
      const [lat, lon] = xy ? [Number(xy[1]), Number(xy[2])] : [NaN, NaN];
      if (xy && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && n.name && !r.fields.has("place")) {
        r.fields.set("place", n.name);
        r.fields.set("latitude", xy[1]);
        r.fields.set("longitude", xy[2]);
      } else b.subject(r, n.name, c.attrs.source ?? "", n.uri);
    } else if (EAD_SUBJECT_ELEMENTS.has(c.name)) {
      const n = nameOf(c, " -- ");
      b.subject(r, n.name, c.attrs.source ?? "", n.uri);
    } else if (c.name === "controlaccess") controlaccess(b, r, c);
    else if (c.name === "head") b.drop("head");
    else b.drop(`controlaccess/${c.name}`);
  }
}

function origination(b: Builder, r: Rec, el: XmlNode): void {
  const role = b.role(el.attrs.label ?? "", "creator");
  const named = elements(el).filter((c) => Object.hasOwn(EAD_NAME_ELEMENTS, c.name));
  for (const c of named) {
    const n = nameOf(c);
    b.agent(r, role, n.name, EAD_NAME_ELEMENTS[c.name], n.dates, n.uri);
  }
  if (!named.length) b.agent(r, role, inline(el), "");
}

// ---- did parts

function physdesc(b: Builder, r: Rec, el: XmlNode): void {
  const pushExtent = (s: string) => squash(s) && r.extents.push(squash(s));
  if (el.name === "physdescset") return void elements(el).forEach((c) => physdesc(b, r, c));
  if (el.name === "physdescstructured") {
    pushExtent([kid(el, "quantity"), kid(el, "unittype")].map((n) => (n ? inline(n) : "")).filter(Boolean).join(" "));
    for (const c of elements(el)) {
      if (c.name === "quantity" || c.name === "unittype") continue;
      if (Object.hasOwn(PHYSDESC_TEXT, c.name)) b.text(r, PHYSDESC_TEXT[c.name], inline(c), c.name);
      else if (c.name === "descriptivenote") b.text(r, { column: "notes", label: "Extent note" }, blocks(c, b).join("\n\n"), "descriptivenote");
      else b.drop(`physdescstructured/${c.name}`);
    }
    return;
  }
  const extents = kids(el, "extent");
  extents.forEach((e) => pushExtent(inline(e)));
  for (const c of elements(el)) {
    if (c.name === "extent") continue;
    if (Object.hasOwn(PHYSDESC_TEXT, c.name)) b.text(r, PHYSDESC_TEXT[c.name], inline(c), c.name);
    else if (c.name === "genreform") b.subject(r, inline(c), c.attrs.source ?? "", c.attrs.identifier ?? c.attrs.authfilenumber ?? "");
    else if (c.name === "physdescstructured" || c.name === "physdescset" || c.name === "physdesc") physdesc(b, r, c);
    else if (c.name === "descriptivenote") b.text(r, { column: "notes", label: "Extent note" }, blocks(c, b).join("\n\n"), "descriptivenote");
    else b.drop(`physdesc/${c.name}`);
  }
  if (!extents.length) pushExtent(el.children.filter((c): c is string => typeof c === "string").join(""));
}

function langmaterial(b: Builder, r: Rec, el: XmlNode): void {
  const langs = descendants(el, "language");
  const code = (l: XmlNode) => (l.attrs.langcode ?? "").trim().toLowerCase();
  const coded = langs.filter((l) => /^[a-z]{2,3}$/.test(code(l)));
  if (coded.length) {
    const known = (r.fields.get("language") ?? "").split(";").filter(Boolean);
    r.fields.set("language", unique([...known, ...coded.map(code)]).join(";"));
  }
  const complete = langs.length > 0 && coded.length === langs.length;
  if (complete) {
    const text = el.children.filter((c): c is string => typeof c === "string").join("");
    const outside = text.replace(/[\s.,;:]+/g, " ").trim();
    // <language> elements with a code and no words: the text beside them is a note of its own (our EAD 2002), not the rest of a sentence.
    const loose = langs.every((l) => !inline(l)) && outside.length > 3;
    const note = [...kids(el, "descriptivenote").flatMap((d) => blocks(d, b)), ...(loose ? [squash(text)] : [])].join("\n\n");
    b.text(r, { column: "language_note", label: "Language of the material" }, note, "langmaterial");
    if (!loose && outside.length > 3) b.drop("langmaterial text beside <language langcode>");
  } else b.text(r, { column: "language_note", label: "Language of the material" }, inline(el), "langmaterial");
  descendants(el, "script").forEach(() => b.drop("script"));
}

function dao(b: Builder, r: Rec, el: XmlNode, fallbackTitle = ""): void {
  if (el.name === "daoset") return daoset(b, r, el);
  if (el.name === "daogrp") {
    const title = inline(kid(el, "daodesc") ?? { name: "", ns: "", attrs: {}, children: [] });
    return void kids(el, "daoloc").forEach((c) => b.addFile(r, c.attrs.href ?? "", c.attrs.title || title, "daoloc"));
  }
  const d = kid(el, "daodesc", "descriptivenote");
  if (!el.attrs.href) return b.drop("dao without href");
  b.addFile(r, el.attrs.href, el.attrs.title || el.attrs.linktitle || (d ? inline(d) : fallbackTitle), "dao");
}

/**
 * EAD3 <daoset>: the addresses of one digital object (ArchivesSpace writes one per file version), with a common
 * <descriptivenote> that serves as the title. A small picture (linkrole "image-thumbnail") next to an IIIF manifest
 * or info.json shows the same thing again, so it is left out, counted.
 */
function daoset(b: Builder, r: Rec, el: XmlNode): void {
  const d = kid(el, "descriptivenote");
  const title = d ? inline(d) : "";
  const daos = kids(el, "dao");
  const hasIiif = daos.some((c) => /^iiif_/.test(fileKind(c.attrs.href ?? "") ?? ""));
  for (const c of kids(el, "dao", "daogrp")) {
    const thumbnail = /thumbnail/i.test(c.attrs.linkrole ?? "");
    if (thumbnail && hasIiif) b.drop("dao (a thumbnail beside an IIIF address)");
    else if (thumbnail && isHttp(c.attrs.href ?? "")) r.files.push({ kind: "image", value: c.attrs.href.trim(), title: c.attrs.linktitle || title });
    else dao(b, r, c, title);
  }
}

function addNote(b: Builder, r: Rec, el: XmlNode): void {
  if (el.name === "bibliography") return bibliographyNote(b, r, el);
  if (el.name === "index") return indexNote(b, r, el);
  let target = EAD_TEXT_ELEMENTS[el.name];
  if (el.name === "processinfo") target = EAD_PROCESSINFO_TYPES[(el.attrs.localtype ?? el.attrs.type ?? "").toLowerCase()] ?? target;
  b.text(r, target, blocks(el, b).join("\n\n"), el.name);
}

function didOf(b: Builder, r: Rec, did: XmlNode, isRoot: boolean): void {
  const dates: DateItem[] = [];
  const ids: string[] = [];
  const containers: { type: string; text: string }[] = [];
  let titled = false;
  for (const c of elements(did)) {
    switch (c.name) {
      case "unitid":
        if (inline(c)) ids.push(inline(c));
        break;
      case "unittitle": {
        const t = inline(c, ["unitdate"]).replace(/[\s,;:]+$/, "");
        descendants(c, "unitdate").forEach((d) => dates.push(unitdate(b, d)));
        if (!titled && t) {
          r.title = t;
          titled = true;
        } else if (t) b.text(r, { column: "notes", label: "Alternative title" }, t, "unittitle (additional)");
        break;
      }
      case "unitdate":
        dates.push(unitdate(b, c));
        break;
      case "unitdatestructured":
        dates.push(...structuredDates(b, c));
        break;
      case "physdesc":
      case "physdescstructured":
      case "physdescset":
        physdesc(b, r, c);
        break;
      case "origination":
        origination(b, r, c);
        break;
      case "langmaterial":
        langmaterial(b, r, c);
        break;
      case "dao":
      case "daoset":
      case "daogrp":
        dao(b, r, c);
        break;
      case "container": {
        const type = squash(c.attrs.type ?? c.attrs.localtype ?? "");
        const v = inline(c);
        // "Box 3" with type "box" (our own EAD3) already names the type.
        const text = type && !v.toLowerCase().startsWith(type.toLowerCase()) ? `${type} ${v}`.trim() : v;
        if (text) containers.push({ type: type.toLowerCase(), text: text.replace(/[;,]\s*/g, " ") });
        break;
      }
      case "repository": {
        const n = isRoot ? descendants(c, "corpname", "name", "persname", "famname")[0] : undefined;
        if (n && !b.agency) b.agency = nameOf(n).name;
        else if (!isRoot) b.drop("repository (in a component)");
        break;
      }
      case "head":
        b.drop("head");
        break;
      default:
        if (Object.hasOwn(EAD_TEXT_ELEMENTS, c.name)) addNote(b, r, c);
        else b.drop(c.name);
    }
  }
  if (ids.length) r.identifier = noSep(ids[0]);
  ids.slice(1).forEach((x) => b.text(r, { column: "notes", label: "Other identifier" }, x, "unitid (additional)"));
  if (containers.length) b.text(r, CONTAINER_TARGET, joinContainers(containers), "container");
  applyDates(b, r, dates);
}

// ---- components

/** Elements of an archdesc or component other than did: notes, access points, the components below. */
function walk(b: Builder, r: Rec, el: XmlNode, isRoot: boolean): void {
  for (const c of elements(el)) {
    if (c.name === "did") continue;
    else if (isComponent(c)) component(b, c, r, false, "");
    else if (c.name === "dsc") {
      for (const d of elements(c)) {
        if (isComponent(d)) component(b, d, r, false, "");
        else b.drop(`dsc/${d.name}`);
      }
    } else if (c.name === "controlaccess") controlaccess(b, r, c);
    else if (c.name === "descgrp") walk(b, r, c, isRoot);
    else if (c.name === "dao" || c.name === "daoset" || c.name === "daogrp") dao(b, r, c);
    else if (Object.hasOwn(EAD_TEXT_ELEMENTS, c.name) || c.name === "index") addNote(b, r, c);
    else if (c.name === "head") b.drop("head");
    else if (["p", "list", "chronlist", "table", "blockquote"].includes(c.name)) {
      // Text that stands by itself in an archdesc, component or descgrp, outside a note element.
      b.text(r, { column: "notes", label: "" }, blocks({ name: "", ns: "", attrs: {}, children: [c] }, b).join("\n\n"), c.name);
    } else b.drop(c.name);
  }
}

function component(b: Builder, el: XmlNode, parent: Rec | null, isRoot: boolean, fallbackTitle: string): void {
  const level = mapLevel(b, el, componentsOf(el).length > 0, isRoot);
  const r = b.newRecord(parent, level);
  if ((el.attrs.audience ?? "").toLowerCase() === "internal") {
    r.published = false;
    b.warn(`a ${isRoot ? "archdesc" : "component"} has audience="internal"; it is written with published = 0`);
  }
  const did = kid(el, "did");
  if (did) didOf(b, r, did, isRoot);
  else b.warn(`a ${isRoot ? "archdesc" : "component"} has no <did>`);
  if (!r.title) {
    r.title = fallbackTitle || r.date || "[untitled]";
    if (!fallbackTitle && !r.date) b.warn(`a component has no title; written as "[untitled]"`);
    else if (!fallbackTitle) b.warn(`a component has no title; its date is used as the title`);
  }
  walk(b, r, el, isRoot);
}

export function importEad(b: Builder, root: XmlNode): void {
  const archdesc = kid(root, "archdesc");
  if (!archdesc) throw new Error(`${b.source}: no <archdesc> in the EAD file`);
  let proper = "";
  let header: XmlNode | null = null;
  for (const c of elements(root)) {
    if (c.name === "archdesc") continue;
    if (c.name === "eadheader" || c.name === "control") {
      const titles = descendants(c, "titleproper");
      const t = titles.find((x) => (x.attrs.type ?? "") !== "filing") ?? titles[0];
      if (t) proper = inline(t, ["num"]);
      const agency = descendants(c, "agencyname")[0];
      if (agency && !b.agency) b.agency = inline(agency);
      header = c;
      b.drop(`${c.name} (only the title, the agency name, rules and description dates are used)`);
    } else b.drop(c.name);
  }
  const before = b.records.length;
  component(b, archdesc, null, true, proper);
  if (header) descriptionOf(b, b.records[before], header);
  if (!b.siteTitle) b.siteTitle = b.records[before]?.title ?? "";
}

/** <abbr>dacs</abbr><citation>Describing Archives...</citation>: the citation alone; the abbreviation only when there is nothing else. */
const rulesName = (n: XmlNode) => inline(n, ["abbr"]) || inline(n);

/**
 * ISAD(G) 3.7.2 and 3.7.3 from the header: EAD3 <conventiondeclaration> and <maintenanceevent> (created, revised),
 * EAD 2002 <descrules>, <creation> and <revisiondesc>. The text is taken as written.
 */
function descriptionOf(b: Builder, r: Rec, header: XmlNode): void {
  const text = (nodes: XmlNode[]) => unique(nodes.map((n) => inline(n)).filter(Boolean)).join("; ");
  b.text(r, EAD_PROCESSINFO_TYPES.rules, unique(descendants(header, "conventiondeclaration", "descrules").map(rulesName).filter(Boolean)).join("; "), "conventiondeclaration/descrules");
  const events = descendants(header, "maintenanceevent").filter((e) => ["created", "revised"].includes(kid(e, "eventtype")?.attrs.value ?? ""));
  const when = events.map((e) => kid(e, "eventdatetime")).filter((x): x is XmlNode => !!x);
  b.text(r, EAD_PROCESSINFO_TYPES.description_dates, text([...when, ...descendants(header, "creation", "change")]), "maintenanceevent/creation");
}

/** "box 1, folder 2" for the levels of one container; a type seen before starts the next one ("box 1, folder 2; box 3"). */
function joinContainers(list: { type: string; text: string }[]): string {
  const groups: { types: Set<string>; texts: string[] }[] = [];
  for (const { type, text } of list) {
    let g = groups[groups.length - 1];
    if (!g || g.types.has(type)) groups.push((g = { types: new Set(), texts: [] }));
    g.types.add(type);
    g.texts.push(text);
  }
  return groups.map((g) => g.texts.join(", ")).join("; ");
}
