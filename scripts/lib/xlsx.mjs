// Read the sheets of an .xlsx file as rows of strings, without a dependency.
// An .xlsx is a ZIP of XML files; this reads the ZIP directory, inflates the parts with node:zlib,
// and picks cell values out of the sheet XML. Values are returned as the file stores them:
// text as text, numbers in their stored form (so 001 typed as a number is already "1", and a date
// formatted as a date is a serial number such as "18354"; the converter warns about both).
// Not read: formulas (their cached result is used), styles, merged cells, more than one cell per address.

import { inflateRawSync } from "node:zlib";

function unzip(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 65535); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("not an .xlsx file (no ZIP directory found)");
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const files = new Map();
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error("broken ZIP directory");
    const method = buf.readUInt16LE(p + 10);
    const size = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString("utf8", p + 46, p + 46 + nameLen);
    p += 46 + nameLen + extraLen + commentLen;
    files.set(name, () => {
      const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
      const data = buf.subarray(start, start + size);
      if (method === 0) return data.toString("utf8");
      if (method === 8) return inflateRawSync(data).toString("utf8");
      throw new Error(`${name}: unsupported ZIP compression ${method}`);
    });
  }
  return files;
}

const unescape = (s) =>
  s.replace(/&(amp|lt|gt|quot|apos|#\d+|#x[0-9a-f]+);/gi, (_, e) =>
    e === "amp" ? "&" : e === "lt" ? "<" : e === "gt" ? ">" : e === "quot" ? '"' : e === "apos" ? "'" :
    String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)));
/** Text of <t> elements inside a fragment (rich text has several runs; phonetic <rPh> runs are skipped). */
const texts = (xml) => unescape([...xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, "").matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>|<t\s*\/>/g)].map((m) => m[1] ?? "").join(""));
const attr = (tag, name) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];
const colIndex = (ref) => [...ref.replace(/\d+$/, "")].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;

/** Returns [{ name, rows: string[][] }] in workbook order. */
export function readXlsx(buf) {
  const zip = unzip(buf);
  const read = (name) => zip.get(name)?.() ?? null;
  const shared = [...(read("xl/sharedStrings.xml") ?? "").matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => texts(m[1]));
  const rels = new Map([...(read("xl/_rels/workbook.xml.rels") ?? "").matchAll(/<Relationship\b[^>]*>/g)].map((m) => [attr(m[0], "Id"), attr(m[0], "Target")]));
  const workbook = read("xl/workbook.xml");
  if (!workbook) throw new Error("not an .xlsx file (no xl/workbook.xml)");
  return [...workbook.matchAll(/<sheet\b[^>]*>/g)].map((m) => {
    const name = unescape(attr(m[0], "name") ?? "");
    const target = rels.get(attr(m[0], "r:id"));
    const path = target?.startsWith("/") ? target.slice(1) : `xl/${target}`;
    const xml = read(path) ?? "";
    const rows = [];
    for (const row of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>|<row\b[^>]*\/>/g)) {
      const cells = [];
      let next = 0;
      for (const c of (row[1] ?? "").matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const ref = attr(c[0], "r");
        const i = ref ? colIndex(ref) : next;
        next = i + 1;
        const t = attr(c[0], "t");
        const body = c[2] ?? "";
        const v = body.match(/<v>([\s\S]*?)<\/v>/)?.[1];
        let value = "";
        if (t === "s") value = shared[Number(v)] ?? "";
        else if (t === "inlineStr") value = texts(body);
        else if (t === "b") value = v === "1" ? "TRUE" : "FALSE";
        else if (v !== undefined) value = unescape(v);
        while (cells.length < i) cells.push("");
        cells[i] = value;
      }
      // Rows left out of the file (empty) are padded, so row numbers in messages match the spreadsheet.
      const r = Number(attr(row[0], "r"));
      while (r && rows.length < r - 1) rows.push([]);
      rows.push(cells);
    }
    return { name, rows };
  });
}
