// CSV text handling without dependencies: an RFC 4180 reader and writer, and encoding detection
// for the files people save from Excel (UTF-8 with or without BOM, or Shift_JIS on Japanese Windows).

/** One table: the header row and the data rows, each row as long as the header (short rows padded). */
export interface Table {
  /** Name used in messages, e.g. "records.csv". */
  name: string;
  header: string[];
  rows: string[][];
  /** Spreadsheet row number of each data row (the header is row 1); differs from index + 2 when empty rows were skipped. */
  rowNumbers?: number[];
}

/**
 * Parse CSV text (RFC 4180): fields separated by commas, rows by CRLF or LF, fields in double quotes
 * may hold commas, line breaks and doubled quotes (""). A BOM at the start is dropped. Empty rows are kept
 * (toTable drops them), so that row numbers match the spreadsheet.
 */
export function parseCsv(text: string): string[][] {
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  let i = 0;
  const endRow = () => {
    row.push(field);
    field = "";
    rows.push(row);
    row = [];
  };
  while (i < text.length) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        quoted = false;
        i++;
        continue;
      }
      field += c;
      i++;
      continue;
    }
    if (c === '"' && field === "") {
      quoted = true;
      i++;
    } else if (c === ",") {
      row.push(field);
      field = "";
      i++;
    } else if (c === "\r" || c === "\n") {
      endRow();
      i += c === "\r" && text[i + 1] === "\n" ? 2 : 1;
    } else {
      field += c;
      i++;
    }
  }
  if (quoted) throw new Error("CSV: a quoted field is not closed (a \" is missing)");
  if (field !== "" || row.length) endRow();
  return rows;
}

/**
 * Turn parsed rows into a table: header names trimmed and lower-cased, rows padded to the header.
 * Rows that are completely empty (a blank line, or only commas, as Excel writes for cleared rows) are dropped.
 */
export function toTable(name: string, rows: string[][]): Table {
  const first = rows.findIndex((r) => r.some((f) => f.trim() !== ""));
  const head = first >= 0 ? rows[first] : [];
  const header = head.map((h) => h.trim().toLowerCase());
  const out: string[][] = [];
  const rowNumbers: number[] = [];
  rows.forEach((r, i) => {
    if (i <= first || !r.some((f) => f.trim() !== "")) return;
    out.push(header.map((_, j) => r[j] ?? ""));
    rowNumbers.push(i + 1);
  });
  return { name, header, rows: out, rowNumbers };
}

const needsQuotes = /[",\r\n]|^\s|\s$/;
/** Write rows as CSV (RFC 4180, CRLF line ends, quotes only where needed). No BOM: add it when writing a file for Excel. */
export function stringifyCsv(rows: (string | number | null | undefined)[][]): string {
  return rows
    .map((r) =>
      r
        .map((v) => {
          const s = v == null ? "" : String(v);
          return needsQuotes.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
        })
        .join(","),
    )
    .join("\r\n") + "\r\n";
}

export type TextEncoding = "utf-8" | "shift_jis";

// TextDecoder exists in browsers and Node; core's tsconfig has neither the DOM nor the Node types.
declare const TextDecoder: new (label: string, opts?: { fatal?: boolean; ignoreBOM?: boolean }) => { decode(b: Uint8Array): string };

/**
 * Decode a file's bytes. UTF-8 is tried first (strictly: one invalid byte fails it); if that fails the
 * file is read as Shift_JIS (Windows-31J, which is what Excel on Japanese Windows writes as "CSV").
 * Shift_JIS text is almost never valid UTF-8, so the order makes the guess safe. A UTF-8 BOM is dropped.
 */
export function decodeText(bytes: Uint8Array): { text: string; encoding: TextEncoding; bom: boolean } {
  const bom = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;
  try {
    const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: false }).decode(bytes);
    return { text, encoding: "utf-8", bom };
  } catch {
    return { text: new TextDecoder("shift_jis").decode(bytes), encoding: "shift_jis", bom: false };
  }
}
