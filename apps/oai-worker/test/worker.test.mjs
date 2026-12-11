// Runs the Worker against a folder of generated files (OAI_DIR) or a tiny built-in fake.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { handle, _resetConfigCache } from "../src/index.js";

const dir = process.env.OAI_DIR; // e.g. .../dist/oai
const fake = {
  "config.json": JSON.stringify({ datestamp: "2026-12-11", prefixes: ["oai_dc", "oai_ead3"], records: false, repositoryIdentifier: "x.example" }),
  "identify.xml": "<I/>", "sets.xml": "<S/>", "formats.xml": "<F/>", "oai_dc/records/all/1.xml": "<R1/>", "oai_dc/records/c5/1.xml": "<R5/>",
  "oai_dc/records/all/2.xml": "<R2/>",
};
const doFetch = async (u, init) => {
  const p = u.replace("https://s.example/oai/", "");
  const body = dir ? (existsSync(`${dir}/${p}`) ? readFileSync(`${dir}/${p}`) : null) : fake[p] ?? null;
  return body === null ? new Response("nf", { status: 404 }) : new Response(init?.method === "HEAD" ? null : body, { status: 200 });
};
const env = { STATIC_BASE: "https://s.example/oai" };
const ask = async (q) => { _resetConfigCache(); const r = await handle(new Request("https://w.example/oai?" + q), env, doFetch); return { status: r.status, text: await r.text() }; };
const code = (t) => /<error code="(\w+)"/.exec(t)?.[1];

test("errors", async () => {
  assert.equal(code((await ask("")).text), "badVerb");
  assert.equal(code((await ask("verb=Nope")).text), "badVerb");
  assert.equal(code((await ask("verb=Identify&x=1")).text), "badArgument");
  assert.equal(code((await ask("verb=Identify&verb=Identify")).text), "badArgument");
  assert.equal(code((await ask("verb=ListRecords")).text), "badArgument");
  assert.equal(code((await ask("verb=ListRecords&metadataPrefix=mods")).text), "cannotDisseminateFormat");
  assert.equal(code((await ask("verb=ListRecords&metadataPrefix=oai_dc&from=2026-1-1")).text), "badArgument");
  assert.equal(code((await ask("verb=ListRecords&metadataPrefix=oai_dc&from=2027-01-01&until=2026-01-01")).text), "badArgument");
  assert.equal(code((await ask("verb=ListRecords&metadataPrefix=oai_dc&from=2030-01-01")).text), "noRecordsMatch");
  assert.equal(code((await ask("verb=ListRecords&metadataPrefix=oai_dc&until=2020-01-01")).text), "noRecordsMatch");
  assert.equal(code((await ask("verb=ListRecords&metadataPrefix=oai_dc&set=zz")).text), "noRecordsMatch");
  assert.equal(code((await ask("verb=ListRecords&resumptionToken=bad")).text), "badResumptionToken");
  assert.equal(code((await ask("verb=ListRecords&resumptionToken=oai_dc.identifiers.all.2")).text), "badResumptionToken");
  assert.equal(code((await ask("verb=ListRecords&resumptionToken=oai_dc.records.all.2&set=c5")).text), "badArgument");
  assert.equal(code((await ask("verb=GetRecord&identifier=oai:other:1&metadataPrefix=oai_dc")).text), "idDoesNotExist");
  assert.equal(code((await ask("verb=GetRecord&identifier=oai:x.example:1&metadataPrefix=mods")).text), "cannotDisseminateFormat");
});
test("files", async () => {
  assert.equal((await ask("verb=Identify")).text, dir ? readFileSync(`${dir}/identify.xml`, "utf8") : "<I/>");
  assert.ok((await ask("verb=ListSets")).text.length > 0);
  assert.ok((await ask("verb=ListMetadataFormats")).text.length > 0);
  const a = await ask("verb=ListRecords&metadataPrefix=oai_dc&from=2000-01-01&until=2100-01-01");
  assert.match(a.text, /ListRecords|R1/);
  const s = await ask("verb=ListRecords&metadataPrefix=oai_dc&set=c5");
  assert.ok(dir ? !code(s.text) || code(s.text) === "noRecordsMatch" : s.text === "<R5/>");
  assert.ok(!code((await ask("verb=ListRecords&resumptionToken=oai_dc.records.all.2")).text));
});
