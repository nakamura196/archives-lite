// EAD <bibliography> and <index> -> the `bibliography` and `index` columns (one entry per line; see notes-list.ts).
// Works for EAD 2002 and EAD3, which share the element names that matter here (bibref, archref, indexentry, ref, ptrgrp).

import { formatIndexLine } from "../notes-list.ts";
import { blocks, elements, inline, kids, squash, type Builder, type Rec, type XmlNode } from "./import-build.ts";
import { EAD_TEXT_ELEMENTS } from "./import-map.ts";

/** Elements that name the term of an index entry (EAD access points). */
const TERM_ELEMENTS = new Set(["persname", "corpname", "famname", "geogname", "name", "occupation", "subject", "genreform", "function", "title"]);

/** A name or heading: EAD3 <part>s joined by ", ", else the text (EAD 2002). */
function termText(el: XmlNode): string {
  const parts = kids(el, "part");
  return parts.length ? parts.map((p) => inline(p)).filter(Boolean).join(", ") : inline(el);
}

/**
 * <bibliography>: each <bibref>, <archref> and list item is one line of `bibliography`. Paragraphs and other text keep
 * going to `publication_note` as before, so a bibliography with only a paragraph reads as it always did.
 */
export function bibliographyNote(b: Builder, r: Rec, el: XmlNode): void {
  const entries: string[] = [];
  const loose: XmlNode[] = [];
  const walk = (n: XmlNode) => {
    for (const c of elements(n)) {
      if (c.name === "bibref" || c.name === "archref") entries.push(inline(c));
      else if (c.name === "list") {
        for (const x of kids(c, "item", "defitem")) entries.push(x.name === "item" ? inline(x) : [kids(x, "label")[0], kids(x, "item")[0]].map((y) => (y ? inline(y) : "")).filter(Boolean).join(": "));
      } else if (c.name === "bibliography") walk(c);
      else loose.push(c);
    }
  };
  walk(el);
  b.text(r, { column: "bibliography", label: "Bibliography" }, entries.filter(Boolean).join("\n"), "bibliography");
  if (loose.length) {
    const rest = blocks({ name: el.name, ns: el.ns, attrs: {}, children: loose }, b).join("\n\n");
    b.text(r, EAD_TEXT_ELEMENTS.bibliography, rest, "bibliography");
  }
}

/** <index>: each <indexentry> is one line "term | reference; reference" of `index`. Sub-entries become "term -- sub-term". */
export function indexNote(b: Builder, r: Rec, el: XmlNode): void {
  const lines: string[] = [];
  const refsOf = (e: XmlNode): string[] => {
    const out: string[] = [];
    for (const c of elements(e)) {
      if (c.name === "ref") out.push(inline(c));
      else if (c.name === "ptrgrp") out.push(...kids(c, "ref").map((x) => inline(x)));
      else if (c.name === "ptr") b.drop("indexentry/ptr (a link with no text)");
    }
    return out.map(squash).filter(Boolean);
  };
  const termsOf = (e: XmlNode): string[] =>
    elements(e).flatMap((c) => (c.name === "namegrp" ? termsOf(c) : TERM_ELEMENTS.has(c.name) ? [termText(c)] : [])).filter(Boolean);
  const entry = (e: XmlNode, prefix: string) => {
    const term = [prefix, termsOf(e).join(", ")].filter(Boolean).join(" -- ");
    const refs = refsOf(e);
    const subs = kids(e, "indexentry");
    if (term && (refs.length || !subs.length)) lines.push(formatIndexLine(term, refs));
    else if (!term) b.drop("indexentry (no term)");
    if (subs.length) b.warn(`sub-entries of an index entry were written as separate lines "term -- sub-term"`);
    subs.forEach((s) => entry(s, term));
    for (const c of elements(e)) {
      if (!["ref", "ptr", "ptrgrp", "namegrp", "indexentry"].includes(c.name) && !TERM_ELEMENTS.has(c.name)) b.drop(`indexentry/${c.name}`);
    }
  };
  const walk = (n: XmlNode) => {
    for (const c of elements(n)) {
      if (c.name === "indexentry") entry(c, "");
      else if (c.name === "index") walk(c);
      else if (c.name === "head" || c.name === "listhead") b.drop(c.name);
      else b.drop(`index/${c.name}`);
    }
  };
  walk(el);
  b.text(r, { column: "index", label: "Index" }, lines.join("\n"), "index");
}
