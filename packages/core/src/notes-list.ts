// The two list notes of a record, `bibliography` and `index`: one entry per line of the cell.
//
//   bibliography   one reference per line, as free text.
//   index          one entry per line: "term | reference". The term is a name, subject or title; the reference says where
//                  to find it ("Box 3", "p. 12", a file number). Several references are separated by ";" like the other
//                  multi-value cells. The line is split at the last "|"; a "|" inside the term or a reference is
//                  written "\|". A line without "|" is a term with no reference.
//
// Pure, shared by the public site, the EAD3 export and the importers.

export interface IndexEntry {
  term: string;
  refs: string[];
}

const lines = (cell: string | null | undefined): string[] => (cell ?? "").split(/\r\n?|\n/).map((l) => l.trim()).filter(Boolean);

/** The references of a bibliography cell. */
export function bibliographyList(cell: string | null | undefined): string[] {
  return lines(cell);
}

const unescapePipe = (s: string) => s.replace(/\\\|/g, "|");

/** The entries of an index cell. A line with an empty term is skipped here and reported by csvToExport. */
export function indexEntries(cell: string | null | undefined): IndexEntry[] {
  const out: IndexEntry[] = [];
  for (const line of lines(cell)) {
    // The last "|" that is not escaped.
    let cut = -1;
    for (let i = 0; i < line.length; i++) {
      if (line[i] === "\\" && line[i + 1] === "|") i++;
      else if (line[i] === "|") cut = i;
    }
    const term = unescapePipe(cut < 0 ? line : line.slice(0, cut)).trim();
    const refs = cut < 0 ? [] : line.slice(cut + 1).split(";").map((r) => unescapePipe(r).trim()).filter(Boolean);
    if (term) out.push({ term, refs });
  }
  return out;
}

/** Lines of an index cell whose term is empty ("| 12"): the reference would be lost. */
export function indexLinesWithoutTerm(cell: string | null | undefined): string[] {
  const kept = indexEntries(cell).length;
  const all = lines(cell);
  return kept === all.length ? [] : all.filter((l) => !indexEntries(l).length);
}

/** The cell line of one entry; the reverse of indexEntries. Writes "\|" for a "|" in the text. */
export function formatIndexLine(term: string, refs: string[]): string {
  const esc = (s: string) => s.replace(/\|/g, "\\|");
  const clean = refs.map((r) => esc(r.replace(/;/g, ",").replace(/\s+/g, " ").trim())).filter(Boolean);
  return clean.length ? `${esc(term.replace(/\s+/g, " ").trim())} | ${clean.join("; ")}` : esc(term.replace(/\s+/g, " ").trim());
}
