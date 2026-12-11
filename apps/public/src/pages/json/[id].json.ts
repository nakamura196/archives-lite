// One JSON file per published collection, generated at build time: /json/<collection id>.json
// A static stand-in for a read-only API: every record of the collection with its names, subjects and files.
// One file per collection (not per record) keeps the file count within the Cloudflare free-plan limit.
// Fields that are empty are left out. The shape is described in apps/docs (display.md, "Data page").
import type { APIRoute } from "astro";
import { roots, subtree, ead3Links, exportedAt, filesOf, fileUrl, repositoryById, recordHref } from "../../lib/data.ts";
import { absoluteUrl } from "../../lib/site.ts";

export function getStaticPaths() {
  return roots.map((r) => ({ params: { id: String(r.id) } }));
}

/** Internal bookkeeping fields that say nothing to a reader of the data. */
const SKIP = new Set(["root_id", "published", "created_at"]);

const compact = (o: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(o).filter(([k, v]) => !SKIP.has(k) && v !== null && v !== undefined && v !== ""));

export const GET: APIRoute = ({ params }) => {
  const rootId = Number(params.id);
  const recs = subtree(rootId);
  const root = recs[0];
  const links = ead3Links(new Set(recs.map((r) => r.id)));
  const agentsOf = new Map<number, Record<string, unknown>[]>();
  for (const l of links.agents) {
    const a = l.agent;
    const list = agentsOf.get(l.record_id) ?? [];
    list.push(compact({ id: a.id, name: a.name, kind: a.kind, role: l.role, dates: a.dates, authority_uri: a.authority_uri }));
    agentsOf.set(l.record_id, list);
  }
  const subjectsOf = new Map<number, Record<string, unknown>[]>();
  for (const l of links.subjects) {
    const s = l.subject;
    const list = subjectsOf.get(l.record_id) ?? [];
    list.push(compact({ id: s.id, term: s.term, scheme: s.scheme, authority_uri: s.authority_uri }));
    subjectsOf.set(l.record_id, list);
  }
  const repo = root.repository_id != null ? repositoryById.get(root.repository_id) ?? null : null;
  const body = {
    format: "archives-lite-collection",
    version: 1,
    generated: exportedAt,
    collection: rootId,
    repository: repo ? { id: repo.id, code: repo.code, name: repo.name } : null,
    records: recs.map((r) => {
      const files = filesOf(r.id).flatMap((d) => {
        const url = fileUrl(d);
        return url ? [compact({ url: absoluteUrl(url), title: d.title, mime: d.mime, width: d.width, height: d.height })] : [];
      });
      return {
        ...compact({ ...r, repository_id: undefined }),
        page: absoluteUrl(recordHref(r)),
        ...(agentsOf.has(r.id) ? { agents: agentsOf.get(r.id) } : {}),
        ...(subjectsOf.has(r.id) ? { subjects: subjectsOf.get(r.id) } : {}),
        ...(files.length ? { files } : {}),
      };
    }),
  };
  return new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json; charset=utf-8" } });
};
