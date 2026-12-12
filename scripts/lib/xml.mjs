// Read an XML file into the plain tree that packages/core/src/csv/import-xml.ts works on.
// The input is untrusted, so: no DTD or external entity is ever read (saxes does not fetch anything; a
// reference to an entity declared in a DTD is an error, which also rules out entity-expansion attacks),
// and the size, the depth and the number of elements are limited.

import { SaxesParser } from "saxes";

export const XML_LIMITS = { bytes: 256 * 1024 * 1024, depth: 256, elements: 5_000_000 };

/** Decode bytes by BOM or by the XML declaration (UTF-8 when neither says otherwise). */
export function decodeXml(bytes) {
  if (bytes.length > XML_LIMITS.bytes) throw new Error(`file is larger than ${XML_LIMITS.bytes / 1024 / 1024} MB`);
  let label = "utf-8";
  if (bytes[0] === 0xff && bytes[1] === 0xfe) label = "utf-16le";
  else if (bytes[0] === 0xfe && bytes[1] === 0xff) label = "utf-16be";
  else {
    const m = /^<\?xml[^>]*?encoding\s*=\s*["']([A-Za-z0-9._-]+)["']/.exec(new TextDecoder("latin1").decode(bytes.subarray(0, 200)));
    if (m) label = m[1];
  }
  let decoder;
  try {
    decoder = new TextDecoder(label, { fatal: true });
  } catch {
    throw new Error(`unsupported encoding "${label}"`);
  }
  return decoder.decode(bytes);
}

/**
 * Parse XML text. Returns { name, ns, attrs, children } with local names, namespace URIs, attribute local names
 * (xlink:href is "href") and children in document order, text as strings (mixed content keeps its order).
 * Throws an Error with line and column for malformed XML.
 */
export function parseXml(text) {
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const parser = new SaxesParser({ xmlns: true, position: true });
  const stack = [];
  let root = null;
  let count = 0;
  let failure = null;
  parser.on("error", (e) => {
    failure ??= e;
  });
  parser.on("opentag", (tag) => {
    if (stack.length >= XML_LIMITS.depth) throw new Error(`elements are nested more than ${XML_LIMITS.depth} deep`);
    if (++count > XML_LIMITS.elements) throw new Error(`more than ${XML_LIMITS.elements} elements`);
    const attrs = {};
    for (const a of Object.values(tag.attributes)) if (a.local !== "xmlns" && a.prefix !== "xmlns") attrs[a.local] = a.value;
    const node = { name: tag.local, ns: tag.uri, attrs, children: [] };
    if (stack.length) stack[stack.length - 1].children.push(node);
    else root = node;
    stack.push(node);
  });
  parser.on("closetag", () => stack.pop());
  const add = (t) => {
    const top = stack[stack.length - 1];
    if (!top) return;
    const last = top.children[top.children.length - 1];
    if (typeof last === "string") top.children[top.children.length - 1] = last + t;
    else top.children.push(t);
  };
  parser.on("text", add);
  parser.on("cdata", add);
  try {
    parser.write(text).close();
  } catch (e) {
    failure ??= e;
  }
  if (failure) throw new Error(`not well-formed XML: ${String(failure.message).replace(/\s+/g, " ")}`);
  if (!root) throw new Error("no root element");
  return root;
}
