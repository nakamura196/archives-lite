// MARC 21 authority records (MARCXML), one per agent: the counterpart of marc.ts for people, families and organizations,
// as ArchivesSpace also exports. Only what the model holds is written:
//   1XX name (100 person, 100 with ind1 3 family, 110 corporate body), $d dates of a person or family, 046 the dates when
//   they are plain (YYYY, YYYY-MM-DD), 400/410 the reading used for sorting, 024 the authority address, 678 the history,
//   040 the agency of the site. 001 is "agent-<id>", the id in this site.
// Positions of 008 the model says nothing about hold the fill character "|". <collection> holds many records in the
// standard, so all agents go into one file (cut by size). Pure function.

import type { Agent } from "./model.ts";
import { utf8Length } from "./eac.ts";
import { escapeXml } from "./ead3.ts";

export interface MarcAuthorityInput { agents: Agent[]; agencyName: string; generatedAt?: string }

const flat = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim();

const DATE = "\\d{4}(?:-\\d{2}(?:-\\d{2})?)?";
/** "1880-1950", "1880-", "-1950" -> [begin, end]; any other text -> null (it is still given in $d). */
function plainRange(text: string): [string, string] | null {
  const m = new RegExp(`^(${DATE})?\\s*[-–—~〜]\\s*(${DATE})?$`).exec(text);
  return m && (m[1] || m[2]) ? [m[1] ?? "", m[2] ?? ""] : null;
}

/** One <record>. */
export function marcAuthorityRecord(a: Agent, agencyName: string, when: string): string {
  const field = (tag: string, ind: string, subs: [string, string][]) => {
    const s = subs.filter(([, v]) => v).map(([c, v]) => `<subfield code="${c}">${escapeXml(v)}</subfield>`).join("");
    return s ? `    <datafield tag="${tag}" ind1="${ind[0]}" ind2="${ind[1]}">${s}</datafield>\n` : "";
  };
  const corporate = a.kind === "corporate";
  const tag = corporate ? "10" : "00";
  // First indicator: 2 = name in direct order (corporate); 3 = family; 1 = family name first (with a comma, or a Chinese, Japanese or
  // Korean name, written that way without one); 0 = as written. ArchivesSpace turns a name with 0 round at the first space.
  const ind1 = (name: string) => (corporate ? "2" : a.kind === "family" ? "3" : /[,，\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(name) ? "1" : "0");
  const name = flat(a.name), sort = flat(a.sort_name), dates = flat(a.dates);
  const range = plainRange(dates);
  // 046: $f/$g birth and death, $s/$t start and end (corporate body, family); $2 edtf = ISO 8601 form.
  const [b, e] = a.kind === "person" ? ["f", "g"] : ["s", "t"];
  return (
    `  <record>\n    <leader>00000nz  a2200000n  4500</leader>\n` +
    `    <controlfield tag="001">agent-${a.id}</controlfield>\n` +
    `    <controlfield tag="008">${when.slice(2, 4)}${when.slice(5, 7)}${when.slice(8, 10)}n||a|nnnaabn          || a||     d</controlfield>\n` +
    (/^https?:\/\//i.test(flat(a.authority_uri)) ? field("024", "7 ", [["a", flat(a.authority_uri)], ["2", "uri"]]) : "") +
    field("040", "  ", [["a", flat(agencyName)], ["c", flat(agencyName)]]) +
    (range ? field("046", "  ", [[b, range[0]], [e, range[1]], ["2", "edtf"]]) : "") +
    // $d is not defined for 110 as a date of the body, so the dates of an organization that are not plain go to 678.
    field(`1${tag}`, `${ind1(name)} `, [["a", name], ["d", corporate ? "" : dates]]) +
    (sort && sort !== name ? field(`4${tag}`, `${ind1(sort)} `, [["a", sort]]) : "") +
    (corporate && dates && !range ? field("678", "1 ", [["a", dates]]) : "") +
    (a.description ?? "").split(/\n{2,}/).map((p) => field("678", corporate ? "1 " : "0 ", [["a", flat(p)]])).join("") +
    `  </record>\n`
  );
}

/** All agents as <collection> documents; a new part starts when one would pass `maxBytes` (UTF-8). */
export function toMarcAuthorityParts(input: MarcAuthorityInput, maxBytes = 20_000_000): string[] {
  const when = input.generatedAt ?? new Date().toISOString();
  const head = `<?xml version="1.0" encoding="UTF-8"?>\n<collection xmlns="http://www.loc.gov/MARC21/slim">\n`, foot = `</collection>\n`;
  const parts: string[] = [];
  let body: string[] = [], size = 0;
  for (const a of input.agents) {
    const x = marcAuthorityRecord(a, input.agencyName, when);
    const n = utf8Length(x);
    if (size + n > maxBytes && body.length) { parts.push(head + body.join("") + foot); body = []; size = 0; }
    body.push(x);
    size += n;
  }
  if (body.length) parts.push(head + body.join("") + foot);
  return parts;
}
