// OAI-PMH 2.0 front for the static files that apps/public writes under /oai/ (see docs/notes/oai-pmh.md).
// It never parses or builds a response body: it checks the arguments, picks one file and streams it.
// That keeps it well inside the free plan (10 ms CPU, 1 to 3 subrequests per harvester request).

const NS = "http://www.openarchives.org/OAI/2.0/";
const VERBS = {
  Identify: [],
  ListMetadataFormats: ["identifier"],
  ListSets: ["resumptionToken"],
  ListIdentifiers: ["metadataPrefix", "from", "until", "set", "resumptionToken"],
  ListRecords: ["metadataPrefix", "from", "until", "set", "resumptionToken"],
  GetRecord: ["identifier", "metadataPrefix"],
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

const XML = { "Content-Type": "text/xml; charset=utf-8" };

/** An OAI-PMH error document (HTTP 200, as the protocol requires). */
function oaiError(base, attrs, code, message) {
  const a = Object.entries(attrs).map(([k, v]) => ` ${k}="${esc(v)}"`).join("");
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<OAI-PMH xmlns="${NS}" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="${NS} ${NS}OAI-PMH.xsd">\n` +
    `  <responseDate>${new Date().toISOString().replace(/\.\d+Z$/, "Z")}</responseDate>\n  <request${a}>${esc(base)}</request>\n  <error code="${code}">${esc(message)}</error>\n</OAI-PMH>\n`;
  return new Response(body, { headers: XML });
}

let cached = null; // { at, value }: config.json of the static site, kept for the life of the isolate
async function getConfig(env, doFetch) {
  if (cached && Date.now() - cached.at < 300_000) return cached.value;
  const res = await doFetch(`${env.STATIC_BASE}/config.json`);
  if (!res.ok) throw new Error(`config.json: HTTP ${res.status}`);
  const value = await res.json();
  cached = { at: Date.now(), value };
  return value;
}

const validDate = (s) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + "T00:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
};

/**
 * Handle one request. `doFetch` is injectable for tests.
 * @param {Request} request @param {{STATIC_BASE: string, RECORDS?: string}} env
 */
export async function handle(request, env, doFetch = fetch) {
  const url = new URL(request.url);
  const base = url.origin + url.pathname;
  let params = url.searchParams;
  if (request.method === "POST") params = new URLSearchParams(await request.text());
  else if (request.method !== "GET" && request.method !== "HEAD") return new Response("Method not allowed", { status: 405 });

  // Repeated arguments are illegal (OAI-PMH 3.1.1).
  const seen = new Set();
  for (const k of params.keys()) {
    if (seen.has(k)) return oaiError(base, {}, "badArgument", `Argument ${k} is repeated`);
    seen.add(k);
  }
  const verb = params.get("verb");
  if (!verb || !(verb in VERBS)) return oaiError(base, {}, "badVerb", verb ? `Illegal verb: ${verb}` : "Missing verb");
  const args = Object.fromEntries([...params].filter(([k]) => k !== "verb"));
  const echo = { verb, ...args };
  for (const k of Object.keys(args)) if (!VERBS[verb].includes(k)) return oaiError(base, {}, "badArgument", `Illegal argument for ${verb}: ${k}`);

  let config;
  try {
    config = await getConfig(env, doFetch);
  } catch (e) {
    return new Response(`OAI static files unavailable: ${e.message}`, { status: 502 });
  }
  const err = (code, msg) => oaiError(base, echo, code, msg);
  const file = async (path) => {
    const res = await doFetch(`${env.STATIC_BASE}/${path}`);
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
    return new Response(request.method === "HEAD" ? null : res.body, { headers: { ...XML, "Cache-Control": "public, max-age=3600" } });
  };
  const exists = async (path) => (await doFetch(`${env.STATIC_BASE}/${path}`, { method: "HEAD" })).ok;
  const idOf = (identifier) => {
    const m = /^oai:([^:]+):(\d+)$/.exec(identifier ?? "");
    return m && m[1] === config.repositoryIdentifier ? Number(m[2]) : null;
  };

  try {
    switch (verb) {
      case "Identify":
        return (await file("identify.xml")) ?? err("badArgument", "identify.xml missing");
      case "ListSets":
        // Only one page of sets is ever written, so no resumptionToken is ever issued.
        if (args.resumptionToken !== undefined) return err("badResumptionToken", "ListSets is never split into pages");
        return (await file("sets.xml")) ?? err("badArgument", "sets.xml missing");
      case "ListMetadataFormats": {
        if (args.identifier !== undefined) {
          const id = idOf(args.identifier);
          if (id === null) return err("idDoesNotExist", "No such identifier");
          if (config.records && !(await exists(`oai_dc/get/${id}.xml`))) return err("idDoesNotExist", "No such identifier");
        }
        return (await file("formats.xml")) ?? err("badArgument", "formats.xml missing");
      }
      case "GetRecord": {
        if (!args.identifier || !args.metadataPrefix) return err("badArgument", "identifier and metadataPrefix are required");
        if (!config.prefixes.includes(args.metadataPrefix)) return err("cannotDisseminateFormat", `Unknown metadataPrefix ${args.metadataPrefix}`);
        const id = idOf(args.identifier);
        if (id === null) return err("idDoesNotExist", "No such identifier");
        if (!config.records) return new Response("GetRecord files were not built (build the site with OAI_RECORDS=1 and set RECORDS=1 here).", { status: 501 });
        const res = await file(`${args.metadataPrefix}/get/${id}.xml`);
        if (res) return res;
        // Not in this format: a record that exists as Dublin Core but has no EAD (it is not a collection).
        return (await exists(`oai_dc/get/${id}.xml`)) ? err("cannotDisseminateFormat", "This record is not available in that format") : err("idDoesNotExist", "No such identifier");
      }
      default: {
        // ListIdentifiers, ListRecords
        const kind = verb === "ListRecords" ? "records" : "identifiers";
        if (args.resumptionToken !== undefined) {
          if (Object.keys(args).length > 1) return err("badArgument", "resumptionToken is an exclusive argument");
          const m = /^([A-Za-z0-9_.!~*'()-]+?)\.(records|identifiers)\.(all|c\d+)\.(\d+)$/.exec(args.resumptionToken);
          if (!m || m[2] !== kind || !config.prefixes.includes(m[1])) return err("badResumptionToken", "Invalid resumptionToken");
          return (await file(`${m[1]}/${kind}/${m[3]}/${m[4]}.xml`)) ?? err("badResumptionToken", "Expired or unknown resumptionToken");
        }
        if (!args.metadataPrefix) return err("badArgument", "metadataPrefix is required");
        if (!config.prefixes.includes(args.metadataPrefix)) return err("cannotDisseminateFormat", `Unknown metadataPrefix ${args.metadataPrefix}`);
        for (const k of ["from", "until"]) if (args[k] !== undefined && !validDate(args[k])) return err("badArgument", `${k} must be a date as YYYY-MM-DD`);
        if (args.from && args.until && args.from > args.until) return err("badArgument", "from is later than until");
        // Every record carries the one datestamp of the last build, so the date range can be answered exactly:
        // inside it the whole list is returned, outside it nothing matches. See docs/notes/oai-pmh.md.
        if ((args.from && args.from > config.datestamp) || (args.until && args.until < config.datestamp)) return err("noRecordsMatch", "No records in that date range");
        if (args.set !== undefined && !/^c\d+$/.test(args.set)) return err("noRecordsMatch", "No such set");
        return (await file(`${args.metadataPrefix}/${kind}/${args.set ?? "all"}/1.xml`)) ?? err("noRecordsMatch", "No such set");
      }
    }
  } catch (e) {
    return new Response(`OAI static files unavailable: ${e.message}`, { status: 502 });
  }
}

export default { fetch: (request, env) => handle(request, env) };
export const _resetConfigCache = () => { cached = null; };
