// MARCXML -> records (see import-xml.ts). Each bibliographic record becomes one top-level record; each authority record of
// a person, family or organization becomes one agent (the counterpart of marc-authority.ts). The fields are
// those of an archival MARC record (the counterpart of marc.ts, which writes them). Text fields are in import-map.ts.

import type { Level } from "../model.ts";
import { elements, inline, kid, kids, squash, type Builder, type Rec, type XmlNode } from "./import-build.ts";
import { datePart, guessFromText } from "./import-ead.ts";
import { MARC_535, MARC_LEVEL_WORDS, MARC_NAME_FIELDS, MARC_NOTE_RANGE, MARC_SUBJECT_FIELDS, MARC_TEXT_FIELDS, type MarcTarget } from "./import-map.ts";

interface Field { tag: string; ind1: string; ind2: string; subs: [string, string][] }

/** Values of the subfields with these codes, in the order they stand in the field (all letters but u, 5, 6, 8 when `codes` is empty). */
const subs = (f: Field, codes: string): string[] =>
  f.subs.filter(([c]) => (codes ? codes.includes(c) : /[a-z]/.test(c) && !"u568".includes(c))).map(([, v]) => squash(v)).filter(Boolean);
const first = (f: Field, code: string) => subs(f, code)[0] ?? "";
/** Trailing ISBD punctuation (" /", " :", ",", ";") removed. */
const trim = (s: string) => squash(s).replace(/[\s,;:/=+]+$/, "");
/** Also the full stop after a word or a number ("papers." but not "Jr." or "U.S."). */
const trimDot = (s: string) => trim(s).replace(/(?<=[a-z]{3}|\d|[)\]])\.$/, "");

function readField(el: XmlNode): Field {
  return {
    tag: el.attrs.tag ?? "", ind1: (el.attrs.ind1 ?? " ").trim(), ind2: (el.attrs.ind2 ?? " ").trim(),
    subs: kids(el, "subfield").map((s): [string, string] => [s.attrs.code ?? "", inline(s)]),
  };
}

/** Returns the number of agents read from authority records. */
export function importMarc(b: Builder, root: XmlNode): number {
  const list = root.name === "record" ? [root] : kids(root, "record");
  let agents = 0;
  for (const rec of list) agents += one(b, rec) ? 1 : 0;
  return agents;
}

/** An authority record: 100 or 110/111 is the name; the dates from $d, else 046; the first http address of 024 or $0/$1; 678 the history. */
function authority(b: Builder, rec: XmlNode): boolean {
  const fields = kids(rec, "datafield").map(readField);
  const f = fields.find((x) => ["100", "110", "111"].includes(x.tag));
  if (!f) {
    b.warn(`a MARC authority record with no 100, 110 or 111 (a subject, title or place heading) was skipped`);
    return false;
  }
  const corporate = f.tag !== "100";
  const nm = (corporate ? subs(f, "ab").map(trimDot).join(". ") : trimDot(subs(f, "abc").join(" ")));
  let dates = corporate ? "" : trim(first(f, "d")).replace(/\.$/, "");
  const f046 = fields.find((x) => x.tag === "046");
  if (!dates && f046) {
    const from = first(f046, "f") || first(f046, "s"), to = first(f046, "g") || first(f046, "t");
    if (from || to) dates = `${from}-${to}`;
  } else if (f046 && trim(dates).replace(/\s/g, "") !== `${first(f046, "f") || first(f046, "s")}-${first(f046, "g") || first(f046, "t")}`) b.drop("MARC 046 (the dates of the heading are used)");
  const uris = [...fields.filter((x) => x.tag === "024").map((x) => first(x, "a")), first(f, "0"), first(f, "1")];
  const history = fields.filter((x) => x.tag === "678").map((x) => subs(x, "ab").join(" ")).filter(Boolean).join("\n\n");
  const agency = fields.find((x) => x.tag === "040");
  if (!b.agency && agency) b.agency = first(agency, "a");
  for (const x of fields) if (x !== f && !["024", "040", "046", "678"].includes(x.tag)) b.drop(`MARC authority ${x.tag}`);
  return b.agentRecord({ name: nm, kind: corporate ? "corporate" : f.ind1 === "3" ? "family" : "person", dates, description: history, uri: uris.find((u) => /^https?:\/\//i.test(u)) ?? "" });
}

/** True when the record gave an agent (an authority record). */
function one(b: Builder, rec: XmlNode): boolean {
  const leader = inline(kid(rec, "leader") ?? { name: "", ns: "", attrs: {}, children: [] });
  if (leader[5] === "d") {
    b.warn(`a MARC record with status "deleted" (leader/05 = d) was skipped`);
    return false;
  }
  if (leader[6] === "z") return authority(b, rec);
  const control = new Map(kids(rec, "controlfield").map((c) => [c.attrs.tag ?? "", inline(c)]));
  const fields = kids(rec, "datafield").map(readField);
  const has = (tag: string) => fields.filter((f) => f.tag === tag);

  // Level: 351 $c, else the record type in the leader.
  const word = (has("351").map((f) => first(f, "c").toLowerCase())[0] ?? "").replace(/\.$/, "");
  let level = (Object.hasOwn(MARC_LEVEL_WORDS, word) ? MARC_LEVEL_WORDS[word] : "") as Level | "";
  if (!level) {
    level = leader[7] === "c" ? "collection" : leader[7] === "d" ? "series" : "item";
    b.warn(`a MARC record has no usable 351 $c; its level was read from the leader as "${level}"`);
  }
  const r = b.newRecord(null, level);

  // Identifier: 099 $a, else 035 $a, else 001.
  const ident = has("099").map((f) => first(f, "a"))[0] || has("035").map((f) => first(f, "a"))[0] || control.get("001") || "";
  r.identifier = squash(ident);

  // Title and dates.
  const f245 = has("245")[0];
  if (f245) r.title = trimDot(subs(f245, "abknp").join(" "));
  if (!r.title) {
    r.title = "[untitled]";
    b.warn(`a MARC record has no 245 $a; its title is "[untitled]"`);
  }
  const f245f = f245 ? subs(f245, "f") : [];
  const bulk = f245 ? subs(f245, "g") : [];
  let dateText = f245f.map(trimDot).join("; ");
  if (!dateText) dateText = has("260").concat(has("264")).map((f) => trimDot(first(f, "c")))[0] ?? "";
  let begin: string | null = null, end: string | null = null;
  const g = guessFromText(dateText.replace(/\b(ca\.?|circa|approximately|about)\s*/gi, "").replace(/[[\]?]/g, ""));
  if (g) ({ begin, end } = g);
  else if (dateText) b.warn(`a MARC date is not a plain year or year range; its text is kept in "date" only`);
  const f008 = control.get("008") ?? "";
  if (!dateText && !begin) {
    const t = f008[6];
    const d1 = /^\d{4}$/.test(f008.slice(7, 11)) ? f008.slice(7, 11) : null;
    const d2 = /^\d{4}$/.test(f008.slice(11, 15)) ? f008.slice(11, 15) : null;
    if (d1 && t && "sepr".includes(t)) [begin, end] = [d1, d1];
    else if (d1 && t && "ikmq".includes(t)) [begin, end] = [d1, d2 ?? d1];
    if (begin) dateText = begin === end ? begin : `${begin}-${end}`;
  }
  r.date = dateText + (bulk.length ? `${dateText ? " " : ""}(bulk: ${bulk.map(trimDot).join("; ")})` : "");
  if (begin && end && begin > end) {
    b.warn(`a date range ends before it begins; its bounds were left out (the text is kept)`);
  } else {
    r.begins = begin ? datePart(begin) ?? "" : "";
    r.ends = end ? datePart(end) ?? "" : "";
  }

  // Language: 041 $a (three-letter codes, possibly run together), else 008/35-37.
  const codes: string[] = [];
  for (const f of has("041")) for (const v of subs(f, "a")) for (let i = 0; i + 3 <= v.length; i += 3) codes.push(v.slice(i, i + 3).toLowerCase());
  if (!codes.length && /^[a-z]{3}$/.test(f008.slice(35, 38))) codes.push(f008.slice(35, 38));
  const langs = [...new Set(codes.filter((c) => /^[a-z]{3}$/.test(c) && !["zxx", "und", "mul", "mis"].includes(c)))];
  if (langs.length) r.fields.set("language", langs.join(";"));

  const usedIdentifier = has("099").length ? "099" : has("035").length ? "035" : "001";
  const seen035 = new Set<Field>();
  for (const f of fields) {
    const tag = f.tag;
    if (tag === "245") continue;
    if (tag === "260" || tag === "264") {
      // The date was read above; place and publisher are not archival description.
      if (subs(f, "ab").length) b.drop(`MARC ${tag} $a $b (place, publisher)`);
    } else if (tag === "300") {
      const ext = trimDot(subs(f, "af").join(" "));
      if (ext) r.extents.push(ext);
      b.text(r, { column: "physical_characteristics", label: "Physical details" }, subs(f, "bc").map(trim).join("; "), "MARC 300 $b $c");
      if (subs(f, "e").length) b.drop("MARC 300 $e (accompanying material)");
    } else if (tag === "351") {
      b.text(r, MARC_TEXT_FIELDS["351"], subs(f, "ab").map(trim).join(" "), "MARC 351");
    } else if (tag === "041") {
      // read above
    } else if (tag === "099") {
      if (f !== has("099")[0]) b.drop("MARC 099 (additional)");
    } else if (tag === "035") {
      if (usedIdentifier === "035" && !seen035.size) seen035.add(f);
      else b.drop("MARC 035 (other identifiers)");
    } else if (tag === "720") {
      b.text(r, { column: "creator_note", label: "" }, subs(f, "a").join(" "), "MARC 720");
    } else if (Object.hasOwn(MARC_NAME_FIELDS, tag)) name(b, r, f);
    else if (MARC_SUBJECT_FIELDS.has(tag)) subject(b, r, f);
    else if (tag === "852") {
      if (!b.agency) b.agency = trim(first(f, "a"));
      else b.drop("MARC 852 (additional)");
    } else if (tag === "856") {
      const url = first(f, "u");
      const title = first(f, "y") || first(f, "z");
      if (f.ind2 === "2") b.text(r, { column: "notes", label: "Related resource" }, `${title} ${url}`.trim(), "MARC 856 (related resource)");
      else if (url) b.addFile(r, url, title, "MARC 856");
      else b.drop("MARC 856 without $u");
    } else if (tag === "535" || Object.hasOwn(MARC_TEXT_FIELDS, tag)) {
      const target: MarcTarget = tag === "535" ? MARC_535[f.ind1 === "2" ? "2" : "*"] : MARC_TEXT_FIELDS[tag];
      b.text(r, target, subs(f, target.sub ?? "").map(trim).join(" "), `MARC ${tag}`);
    } else if (MARC_NOTE_RANGE.test(tag)) {
      b.text(r, { column: "notes", label: `Note (${tag})` }, subs(f, "").map(trim).join(" "), `MARC ${tag}`);
    } else b.drop(`MARC ${tag}`);
  }
  for (const tag of ["005", "003"]) if (control.has(tag)) b.drop(`MARC ${tag}`);
  if (control.has("001") && usedIdentifier !== "001") b.drop("MARC 001 (another identifier is used)");
  if (!langs.length && !f008) b.drop("MARC 008");
  return false;
}

/** 100/110/111 (creator), 6XX (subject), 7XX (role from $e or $4). */
function name(b: Builder, r: Rec, f: Field): void {
  const spec = MARC_NAME_FIELDS[f.tag];
  const corporate = spec.kind === "corporate";
  const parts = corporate ? subs(f, "ab") : subs(f, "a");
  const nm = parts.map(trimDot).join(". ");
  const dates = corporate ? "" : trim(first(f, "d")).replace(/\.$/, "");
  const kind = corporate ? "corporate" : f.ind1 === "3" ? "family" : "person";
  if (spec.role === "subject" && subs(f, "vxyz").length) b.drop(`MARC ${f.tag} subdivisions ($v $x $y $z after a name)`);
  const relator = first(f, "e") || first(f, "4");
  const role = spec.role === "*" ? b.role(relator, "subject") : spec.role;
  b.agent(r, role, nm, kind, dates, first(f, "0") || first(f, "1"));
}

function subject(b: Builder, r: Rec, f: Field): void {
  const scheme = f.ind2 === "0" ? "lcsh" : f.ind2 === "2" ? "mesh" : f.ind2 === "7" ? first(f, "2").toLowerCase() : "";
  const uri = first(f, "0");
  if (f.tag === "653") return void subs(f, "a").forEach((t) => b.subject(r, trimDot(t), scheme, ""));
  // Subdivisions ($v form, $x general, $y chronological, $z geographic) follow the main term.
  const term = f.subs.filter(([c]) => "avxyz".includes(c)).map(([, v]) => trimDot(v)).filter(Boolean).join(" -- ");
  b.subject(r, term, scheme, uri);
}
