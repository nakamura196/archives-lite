import { Hono } from "hono";
import type { Context } from "hono";
import { EDITABLE_FIELDS, isLevel, AGENT_KINDS, AGENT_ROLES, PAGE_SIZE, MAX_PAGE_SIZE } from "@archives-lite/core";
import type { ArchivalRecord, Page, PublicBlock, RecordDetail, Repository, TreeNode } from "@archives-lite/core";
import { requireAccess } from "./auth.ts";
import type { AppEnv } from "./env.ts";

const app = new Hono<AppEnv>();

app.use("/api/*", requireAccess);
app.use("/files/*", requireAccess);

app.onError((err, c) => {
  console.error(err);
  return c.json({ error: "internal_error" }, 500);
});

const TREE_COLS = "r.id, r.parent_id, r.position, r.level, r.identifier, r.title, r.date_expression, r.published";
const CHILD_COUNT = "(SELECT COUNT(*) FROM records c WHERE c.parent_id = r.id) AS child_count";

function idParam(c: Context<AppEnv>, name = "id"): number | null {
  const n = Number(c.req.param(name));
  return Number.isInteger(n) && n > 0 ? n : null;
}

function likeEscape(s: string) {
  return `%${s.replace(/[\\%_]/g, (m) => "\\" + m)}%`;
}

/** offset/limit from the query string, clamped. */
function paging(c: Context<AppEnv>) {
  const offset = Math.max(0, Math.floor(Number(c.req.query("offset")) || 0));
  const limit = Math.min(MAX_PAGE_SIZE, Math.max(1, Math.floor(Number(c.req.query("limit")) || PAGE_SIZE)));
  return { offset, limit };
}

/** Run a page query and its count in one round trip. Both statements take the same binds (count first). */
async function page<T>(db: D1Database, countSql: string, listSql: string, binds: unknown[], offset: number, limit: number): Promise<Page<T>> {
  const [n, rows] = await db.batch([
    db.prepare(countSql).bind(...binds),
    db.prepare(`${listSql} LIMIT ? OFFSET ?`).bind(...binds, limit, offset),
  ]);
  return { items: rows.results as T[], total: (n.results[0] as { n: number }).n, offset, limit };
}

const nowIso = () => new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

// ---------- who am I ----------
app.get("/api/me", (c) => c.json({ user: c.get("user"), agency: c.env.AGENCY_NAME }));

// ---------- records ----------
app.get("/api/roots", async (c) => {
  const { offset, limit } = paging(c);
  const q = (c.req.query("q") ?? "").trim();
  let where = "r.parent_id IS NULL";
  const binds: unknown[] = [];
  const repo = Number(c.req.query("repo"));
  if (Number.isInteger(repo) && repo > 0) {
    where += " AND r.repository_id = ?";
    binds.push(repo);
  }
  if (q) {
    where += " AND (r.title LIKE ? ESCAPE '\\' OR r.identifier LIKE ? ESCAPE '\\')";
    binds.push(likeEscape(q), likeEscape(q));
  }
  return c.json(
    await page<TreeNode & { child_count: number; repository_id: number | null }>(
      c.env.DB,
      `SELECT COUNT(*) AS n FROM records r WHERE ${where}`,
      `SELECT ${TREE_COLS}, r.repository_id, ${CHILD_COUNT} FROM records r WHERE ${where} ORDER BY r.position, r.id`,
      binds, offset, limit,
    ),
  );
});

/** One tree node (the tree in the record page starts from its collection). */
app.get("/api/records/:id/node", async (c) => {
  const id = idParam(c);
  if (!id) return c.json({ error: "bad_id" }, 400);
  const row = await c.env.DB.prepare(`SELECT ${TREE_COLS}, ${CHILD_COUNT} FROM records r WHERE r.id = ?`).bind(id).first();
  return row ? c.json(row) : c.json({ error: "not_found" }, 404);
});

app.get("/api/records/:id", async (c) => {
  const id = idParam(c);
  if (!id) return c.json({ error: "bad_id" }, 400);
  const db = c.env.DB;
  const [rec, ancestors, agents, subjects, dos, count, repo] = await db.batch([
    db.prepare("SELECT * FROM records WHERE id = ?").bind(id),
    db.prepare(
      `WITH RECURSIVE a(id, parent_id, depth) AS (
         SELECT id, parent_id, 0 FROM records WHERE id = ?
         UNION ALL SELECT r.id, r.parent_id, a.depth + 1 FROM records r JOIN a ON r.id = a.parent_id)
       SELECT r.id, r.title, r.level, r.identifier, r.published FROM a JOIN records r ON r.id = a.id
       WHERE a.depth > 0 ORDER BY a.depth DESC`,
    ).bind(id),
    db.prepare(
      "SELECT ag.*, ra.role FROM record_agents ra JOIN agents ag ON ag.id = ra.agent_id WHERE ra.record_id = ? ORDER BY ra.role, ag.name",
    ).bind(id),
    db.prepare(
      "SELECT s.* FROM record_subjects rs JOIN subjects s ON s.id = rs.subject_id WHERE rs.record_id = ? ORDER BY s.term",
    ).bind(id),
    db.prepare("SELECT * FROM digital_objects WHERE record_id = ? ORDER BY position, id").bind(id),
    db.prepare("SELECT COUNT(*) AS n FROM records WHERE parent_id = ?").bind(id),
    db.prepare(
      `SELECT rp.* FROM records me JOIN records root ON root.id = COALESCE(me.root_id, me.id)
       JOIN repositories rp ON rp.id = root.repository_id WHERE me.id = ?`,
    ).bind(id),
  ]);
  const r = rec.results[0] as ArchivalRecord | undefined;
  if (!r) return c.json({ error: "not_found" }, 404);
  const anc = ancestors.results as RecordDetail["ancestors"];
  const repository = (repo.results[0] as Repository | undefined) ?? null;
  // The top-most thing to switch on before this record can appear publicly.
  const hiddenAncestor = anc.find((a) => !a.published);
  const public_block: PublicBlock =
    repository && !repository.published
      ? { by: "repository", repository }
      : hiddenAncestor
        ? { by: "ancestor", id: hiddenAncestor.id, title: hiddenAncestor.title }
        : null;
  const detail: RecordDetail = {
    ...r,
    ancestors: anc,
    repository,
    public_block,
    agents: agents.results as RecordDetail["agents"],
    subjects: subjects.results as RecordDetail["subjects"],
    digital_objects: dos.results as RecordDetail["digital_objects"],
    child_count: (count.results[0] as { n: number }).n,
  };
  return c.json(detail);
});

/**
 * Children, one page at a time. `around=<childId>` returns the page that contains that child
 * (the tree uses it to open the page on the path to the current record).
 */
app.get("/api/records/:id/children", async (c) => {
  const id = idParam(c);
  if (!id) return c.json({ error: "bad_id" }, 400);
  let { offset, limit } = paging(c);
  const around = Number(c.req.query("around"));
  if (Number.isInteger(around) && around > 0) {
    const row = await c.env.DB.prepare(
      `SELECT COUNT(*) AS n FROM records s, records me
       WHERE me.id = ? AND me.parent_id = ? AND s.parent_id = ?
         AND (s.position < me.position OR (s.position = me.position AND s.id < me.id))`,
    ).bind(around, id, id).first<{ n: number }>();
    if (row) offset = Math.floor(row.n / limit) * limit;
  }
  return c.json(
    await page<TreeNode & { child_count: number }>(
      c.env.DB,
      "SELECT COUNT(*) AS n FROM records r WHERE r.parent_id = ?",
      `SELECT ${TREE_COLS}, ${CHILD_COUNT} FROM records r WHERE r.parent_id = ? ORDER BY r.position, r.id`,
      [id], offset, limit,
    ),
  );
});

/** Whole subtree with links, for EAD3 export in the browser. */
app.get("/api/records/:id/subtree", async (c) => {
  const id = idParam(c);
  if (!id) return c.json({ error: "bad_id" }, 400);
  const db = c.env.DB;
  const sub = `WITH RECURSIVE t(id) AS (SELECT ? UNION ALL SELECT r.id FROM records r JOIN t ON r.parent_id = t.id)`;
  const [recs, agents, subjects] = await db.batch([
    db.prepare(`${sub} SELECT r.* FROM records r JOIN t ON r.id = t.id`).bind(id),
    db.prepare(
      `${sub} SELECT ra.record_id, ra.role, ag.id, ag.kind, ag.name, ag.dates, ag.description, ag.authority_uri
       FROM record_agents ra JOIN t ON ra.record_id = t.id JOIN agents ag ON ag.id = ra.agent_id`,
    ).bind(id),
    db.prepare(
      `${sub} SELECT rs.record_id, s.id, s.term, s.scheme, s.authority_uri
       FROM record_subjects rs JOIN t ON rs.record_id = t.id JOIN subjects s ON s.id = rs.subject_id`,
    ).bind(id),
  ]);
  if (!recs.results.length) return c.json({ error: "not_found" }, 404);
  return c.json({
    rootId: id,
    agency: c.env.AGENCY_NAME,
    records: recs.results,
    agents: (agents.results as any[]).map(({ record_id, role, ...agent }) => ({ record_id, role, agent })),
    subjects: (subjects.results as any[]).map(({ record_id, ...subject }) => ({ record_id, subject })),
  });
});

function pickEditable(body: Record<string, unknown>): { ok: true; values: Record<string, unknown> } | { ok: false; error: string } {
  const values: Record<string, unknown> = {};
  for (const f of EDITABLE_FIELDS) {
    if (!(f in body)) continue;
    let v = body[f];
    if (f === "level") {
      if (!isLevel(v)) return { ok: false, error: "bad_level" };
    } else if (f === "published") {
      v = v ? 1 : 0;
    } else if (f === "title") {
      if (typeof v !== "string" || !v.trim()) return { ok: false, error: "title_required" };
      v = v.trim();
    } else {
      if (v !== null && typeof v !== "string") return { ok: false, error: `bad_${f}` };
      v = typeof v === "string" && v.trim() === "" ? null : v;
    }
    values[f] = v;
  }
  return { ok: true, values };
}

app.post("/api/records", async (c) => {
  const body = await c.req.json<Record<string, unknown>>();
  const picked = pickEditable(body);
  if (!picked.ok) return c.json({ error: picked.error }, 400);
  const v = picked.values;
  if (!v.title) return c.json({ error: "title_required" }, 400);
  if (!v.level) return c.json({ error: "bad_level" }, 400);
  const parentId = body.parent_id == null ? null : Number(body.parent_id);
  const db = c.env.DB;
  let rootId: number | null = null;
  let repositoryId: number | null = null;
  if (parentId !== null) {
    const p = await db.prepare("SELECT id, root_id FROM records WHERE id = ?").bind(parentId).first<{ id: number; root_id: number }>();
    if (!p) return c.json({ error: "parent_not_found" }, 400);
    rootId = p.root_id ?? p.id;
  } else {
    // A new collection needs a repository; when there is only one, it is used.
    const wanted = body.repository_id == null ? null : Number(body.repository_id);
    const { results } = await db.prepare("SELECT id FROM repositories ORDER BY id").all<{ id: number }>();
    if (wanted !== null) {
      if (!results.some((x) => x.id === wanted)) return c.json({ error: "repository_not_found" }, 400);
      repositoryId = wanted;
    } else if (results.length === 1) {
      repositoryId = results[0].id;
    } else {
      return c.json({ error: "repository_required" }, 400);
    }
  }
  const cols = Object.keys(v);
  const row = await db
    .prepare(
      `INSERT INTO records (parent_id, root_id, repository_id, position, ${cols.join(", ")})
       VALUES (?, ?, ?, (SELECT COALESCE(MAX(position), 0) + 1 FROM records WHERE parent_id IS ?), ${cols.map(() => "?").join(", ")})
       RETURNING id`,
    )
    .bind(parentId, rootId, repositoryId, parentId, ...cols.map((k) => v[k]))
    .first<{ id: number }>();
  const id = row!.id;
  if (rootId === null) await db.prepare("UPDATE records SET root_id = id WHERE id = ?").bind(id).run();
  return c.json({ id }, 201);
});

app.patch("/api/records/:id", async (c) => {
  const id = idParam(c);
  if (!id) return c.json({ error: "bad_id" }, 400);
  const body = await c.req.json<Record<string, unknown>>();
  const picked = pickEditable(body);
  if (!picked.ok) return c.json({ error: picked.error }, 400);
  const v = picked.values;
  if ("repository_id" in body) {
    // Only a collection (top-level record) carries a repository.
    const me = await c.env.DB.prepare(
      "SELECT r.parent_id, (SELECT COUNT(*) FROM repositories WHERE id = ?) AS ok FROM records r WHERE r.id = ?",
    ).bind(Number(body.repository_id), id).first<{ parent_id: number | null; ok: number }>();
    if (!me) return c.json({ error: "not_found" }, 404);
    if (me.parent_id !== null) return c.json({ error: "not_a_collection" }, 400);
    if (!me.ok) return c.json({ error: "repository_not_found" }, 400);
    v.repository_id = Number(body.repository_id);
  }
  const cols = Object.keys(v);
  if (!cols.length) return c.json({ ok: true });
  const res = await c.env.DB.prepare(
    `UPDATE records SET ${cols.map((k) => `${k} = ?`).join(", ")}, updated_at = ? WHERE id = ?`,
  ).bind(...cols.map((k) => v[k]), nowIso(), id).run();
  if (!res.meta.changes) return c.json({ error: "not_found" }, 404);
  return c.json({ ok: true });
});

app.delete("/api/records/:id", async (c) => {
  const id = idParam(c);
  if (!id) return c.json({ error: "bad_id" }, 400);
  const db = c.env.DB;
  const n = await db.prepare("SELECT COUNT(*) AS n FROM records WHERE parent_id = ?").bind(id).first<{ n: number }>();
  if (n && n.n > 0) return c.json({ error: "has_children" }, 409);
  const { results: files } = await db.prepare("SELECT r2_key FROM digital_objects WHERE record_id = ? AND r2_key IS NOT NULL").bind(id).all<{ r2_key: string }>();
  await db.batch([
    db.prepare("DELETE FROM record_agents WHERE record_id = ?").bind(id),
    db.prepare("DELETE FROM record_subjects WHERE record_id = ?").bind(id),
    db.prepare("DELETE FROM digital_objects WHERE record_id = ?").bind(id),
    db.prepare("DELETE FROM records WHERE id = ?").bind(id),
  ]);
  if (files.length) await c.env.FILES.delete(files.map((f) => f.r2_key));
  return c.json({ ok: true });
});

/** Move a record under a new parent (or to top level) at a given index among its new siblings. */
app.post("/api/records/:id/move", async (c) => {
  const id = idParam(c);
  if (!id) return c.json({ error: "bad_id" }, 400);
  const body = await c.req.json<{ parent_id: number | null; index: number }>();
  const parentId = body.parent_id == null ? null : Number(body.parent_id);
  const db = c.env.DB;
  const me = await db.prepare(
    `SELECT r.id, r.parent_id, r.root_id, root.repository_id AS root_repository
     FROM records r LEFT JOIN records root ON root.id = COALESCE(r.root_id, r.id) WHERE r.id = ?`,
  ).bind(id).first<{ id: number; parent_id: number | null; root_id: number; root_repository: number | null }>();
  if (!me) return c.json({ error: "not_found" }, 404);
  // A record moved to the top level stays in its old collection's repository; a collection moved
  // under another record drops its own and follows its new root.
  const repositoryId = parentId === null ? me.root_repository : null;
  let newRoot = id;
  if (parentId !== null) {
    // Refuse to move a record into its own subtree.
    const loop = await db.prepare(
      `WITH RECURSIVE a(id, parent_id) AS (SELECT id, parent_id FROM records WHERE id = ?
         UNION ALL SELECT r.id, r.parent_id FROM records r JOIN a ON r.id = a.parent_id)
       SELECT COUNT(*) AS n FROM a WHERE id = ?`,
    ).bind(parentId, id).first<{ n: number }>();
    if (!loop || loop.n > 0) return c.json({ error: "cycle" }, 400);
    const p = await db.prepare("SELECT id, root_id FROM records WHERE id = ?").bind(parentId).first<{ id: number; root_id: number }>();
    if (!p) return c.json({ error: "parent_not_found" }, 400);
    newRoot = p.root_id ?? p.id;
  }
  const { results: siblings } = await db.prepare(
    "SELECT id, position FROM records WHERE parent_id IS ? AND id != ? ORDER BY position, id",
  ).bind(parentId, id).all<{ id: number; position: number }>();
  const index = Math.max(0, Math.min(Number(body.index) || 0, siblings.length));
  const order = [...siblings.map((s) => s.id)];
  order.splice(index, 0, id);
  const current = new Map(siblings.map((s) => [s.id, s.position]));
  const stmts: D1PreparedStatement[] = [];
  // Only rewrite positions that actually change (each UPDATE counts against D1's write quota).
  order.forEach((rid, i) => {
    const pos = i + 1;
    if (rid === id) {
      stmts.push(
        db.prepare("UPDATE records SET parent_id = ?, position = ?, repository_id = ?, updated_at = ? WHERE id = ?")
          .bind(parentId, pos, repositoryId, nowIso(), id),
      );
    } else if (current.get(rid) !== pos) {
      stmts.push(db.prepare("UPDATE records SET position = ? WHERE id = ?").bind(pos, rid));
    }
  });
  if (newRoot !== me.root_id) {
    stmts.push(
      db.prepare(
        `UPDATE records SET root_id = ? WHERE id IN (
           WITH RECURSIVE t(id) AS (SELECT ? UNION ALL SELECT r.id FROM records r JOIN t ON r.parent_id = t.id) SELECT id FROM t)`,
      ).bind(newRoot, id),
    );
  }
  await db.batch(stmts);
  return c.json({ ok: true });
});

/**
 * Publish or unpublish a record and everything below it (ArchivesSpace: "Publish All").
 * Only rows whose flag changes are written; `dry_run` returns the count without writing,
 * so the screen can show how many rows (of D1's daily write quota) the change will use.
 */
app.post("/api/records/:id/publish-tree", async (c) => {
  const id = idParam(c);
  if (!id) return c.json({ error: "bad_id" }, 400);
  const b = await c.req.json<{ published: boolean; dry_run?: boolean }>();
  const flag = b.published ? 1 : 0;
  const db = c.env.DB;
  const sub = "WITH RECURSIVE t(id) AS (SELECT ? UNION ALL SELECT r.id FROM records r JOIN t ON r.parent_id = t.id)";
  const n = await db.prepare(
    `${sub} SELECT COUNT(*) AS total, SUM(CASE WHEN r.published != ? THEN 1 ELSE 0 END) AS changed FROM records r JOIN t ON r.id = t.id`,
  ).bind(id, flag).first<{ total: number; changed: number | null }>();
  if (!n?.total) return c.json({ error: "not_found" }, 404);
  const counts = { total: n.total, changed: n.changed ?? 0 };
  if (b.dry_run || !counts.changed) return c.json(counts);
  // Same cap as the import scripts: one click must not use more than half of the account's daily quota.
  if (counts.changed > 50_000) return c.json({ error: "too_many_rows", ...counts }, 409);
  const res = await db.prepare(
    `UPDATE records SET published = ?, updated_at = ? WHERE published != ? AND id IN (${sub} SELECT id FROM t)`,
  ).bind(flag, nowIso(), flag, id).run();
  return c.json({ ...counts, changed: res.meta.changes });
});

// ---------- repositories ----------
app.get("/api/repositories", async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT rp.*, (SELECT COUNT(*) FROM records r WHERE r.parent_id IS NULL AND r.repository_id = rp.id) AS collection_count
     FROM repositories rp ORDER BY rp.id`,
  ).all();
  return c.json(results);
});

function pickRepository(b: Record<string, unknown>) {
  const code = typeof b.code === "string" ? b.code.trim() : "";
  const name = typeof b.name === "string" ? b.name.trim() : "";
  if (!/^[A-Za-z0-9._-]{1,40}$/.test(code)) return { error: "bad_code" } as const;
  if (!name) return { error: "name_required" } as const;
  return { code, name, published: b.published ? 1 : 0 } as const;
}

app.post("/api/repositories", async (c) => {
  const v = pickRepository(await c.req.json());
  if ("error" in v) return c.json(v, 400);
  const dup = await c.env.DB.prepare("SELECT 1 AS x FROM repositories WHERE code = ?").bind(v.code).first();
  if (dup) return c.json({ error: "code_taken" }, 409);
  const row = await c.env.DB.prepare("INSERT INTO repositories (code, name, published) VALUES (?, ?, ?) RETURNING id")
    .bind(v.code, v.name, v.published).first<{ id: number }>();
  return c.json(row, 201);
});

app.patch("/api/repositories/:id", async (c) => {
  const id = idParam(c);
  if (!id) return c.json({ error: "bad_id" }, 400);
  const v = pickRepository(await c.req.json());
  if ("error" in v) return c.json(v, 400);
  const dup = await c.env.DB.prepare("SELECT 1 AS x FROM repositories WHERE code = ? AND id != ?").bind(v.code, id).first();
  if (dup) return c.json({ error: "code_taken" }, 409);
  const res = await c.env.DB.prepare("UPDATE repositories SET code = ?, name = ?, published = ? WHERE id = ?")
    .bind(v.code, v.name, v.published, id).run();
  if (!res.meta.changes) return c.json({ error: "not_found" }, 404);
  return c.json({ ok: true });
});

app.delete("/api/repositories/:id", async (c) => {
  const id = idParam(c);
  if (!id) return c.json({ error: "bad_id" }, 400);
  const n = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM records WHERE repository_id = ?").bind(id).first<{ n: number }>();
  if (n && n.n > 0) return c.json({ error: "has_collections" }, 409);
  await c.env.DB.prepare("DELETE FROM repositories WHERE id = ?").bind(id).run();
  return c.json({ ok: true });
});

// ---------- search ----------

app.get("/api/search", async (c) => {
  const q = (c.req.query("q") ?? "").trim();
  const limit = Math.min(Number(c.req.query("limit")) || 50, 200);
  if (!q) return c.json([]);
  const terms = q.split(/\s+/).filter(Boolean).slice(0, 8);
  const long = terms.filter((t) => [...t].length >= 3);
  const short = terms.filter((t) => [...t].length < 3);
  const where: string[] = [];
  const binds: unknown[] = [];
  let from = "records r";
  if (long.length) {
    from = "records_fts f JOIN records r ON r.id = f.rowid";
    where.push("records_fts MATCH ?");
    binds.push(long.map((t) => `"${t.replace(/"/g, '""')}"`).join(" AND "));
  }
  for (const t of short) {
    where.push(
      "(r.title LIKE ? ESCAPE '\\' OR r.identifier LIKE ? ESCAPE '\\' OR r.creator_note LIKE ? ESCAPE '\\' OR r.scope_content LIKE ? ESCAPE '\\' OR r.notes LIKE ? ESCAPE '\\')",
    );
    const p = likeEscape(t);
    binds.push(p, p, p, p, p);
  }
  const order = long.length ? "ORDER BY f.rank" : "ORDER BY r.root_id, r.id";
  const { results } = await c.env.DB.prepare(
    `SELECT ${TREE_COLS}, r.root_id, root.title AS root_title
     FROM ${from} LEFT JOIN records root ON root.id = r.root_id
     WHERE ${where.join(" AND ")} ${order} LIMIT ?`,
  ).bind(...binds, limit).all();
  return c.json(results);
});

// ---------- agents & subjects ----------
/** Agents or subjects, filtered by a substring of `col`, one page at a time. */
function authorityList(table: "agents" | "subjects", col: "name" | "term") {
  return async (c: Context<AppEnv>) => {
    const { offset, limit } = paging(c);
    const q = (c.req.query("q") ?? "").trim();
    const where = q ? `WHERE ${col} LIKE ? ESCAPE '\\'` : "";
    return c.json(
      await page(c.env.DB, `SELECT COUNT(*) AS n FROM ${table} ${where}`, `SELECT * FROM ${table} ${where} ORDER BY ${col}, id`, q ? [likeEscape(q)] : [], offset, limit),
    );
  };
}

/** An agent or subject with one page of the records linked to it. */
async function authorityDetail(c: Context<AppEnv>, table: "agents" | "subjects", countSql: string, listSql: string) {
  const id = idParam(c);
  if (!id) return c.json({ error: "bad_id" }, 400);
  const { offset, limit } = paging(c);
  const db = c.env.DB;
  const [a, n, recs] = await db.batch([
    db.prepare(`SELECT * FROM ${table} WHERE id = ?`).bind(id),
    db.prepare(countSql).bind(id),
    db.prepare(`${listSql} LIMIT ? OFFSET ?`).bind(id, limit, offset),
  ]);
  if (!a.results.length) return c.json({ error: "not_found" }, 404);
  const records: Page<unknown> = { items: recs.results, total: (n.results[0] as { n: number }).n, offset, limit };
  return c.json({ ...(a.results[0] as object), records });
}

app.get("/api/agents", authorityList("agents", "name"));

app.get("/api/agents/:id", (c) =>
  authorityDetail(
    c,
    "agents",
    "SELECT COUNT(*) AS n FROM record_agents WHERE agent_id = ?",
    `SELECT ${TREE_COLS}, ra.role FROM record_agents ra JOIN records r ON r.id = ra.record_id WHERE ra.agent_id = ? ORDER BY r.root_id, r.id, ra.role`,
  ),
);

app.post("/api/agents", async (c) => {
  const b = await c.req.json<Record<string, string | null>>();
  if (!b.name?.trim()) return c.json({ error: "name_required" }, 400);
  if (!(AGENT_KINDS as readonly string[]).includes(b.kind ?? "")) return c.json({ error: "bad_kind" }, 400);
  const row = await c.env.DB.prepare(
    "INSERT INTO agents (kind, name, dates, description, authority_uri) VALUES (?, ?, ?, ?, ?) RETURNING id",
  ).bind(b.kind, b.name.trim(), b.dates || null, b.description || null, b.authority_uri || null).first<{ id: number }>();
  return c.json(row, 201);
});

app.patch("/api/agents/:id", async (c) => {
  const id = idParam(c);
  if (!id) return c.json({ error: "bad_id" }, 400);
  const b = await c.req.json<Record<string, string | null>>();
  if (!b.name?.trim()) return c.json({ error: "name_required" }, 400);
  if (!(AGENT_KINDS as readonly string[]).includes(b.kind ?? "")) return c.json({ error: "bad_kind" }, 400);
  await c.env.DB.prepare(
    "UPDATE agents SET kind = ?, name = ?, dates = ?, description = ?, authority_uri = ? WHERE id = ?",
  ).bind(b.kind, b.name.trim(), b.dates || null, b.description || null, b.authority_uri || null, id).run();
  return c.json({ ok: true });
});

app.get("/api/subjects", authorityList("subjects", "term"));

app.get("/api/subjects/:id", (c) =>
  authorityDetail(
    c,
    "subjects",
    "SELECT COUNT(*) AS n FROM record_subjects WHERE subject_id = ?",
    `SELECT ${TREE_COLS} FROM record_subjects rs JOIN records r ON r.id = rs.record_id WHERE rs.subject_id = ? ORDER BY r.root_id, r.id`,
  ),
);

app.post("/api/subjects", async (c) => {
  const b = await c.req.json<Record<string, string | null>>();
  if (!b.term?.trim()) return c.json({ error: "term_required" }, 400);
  const row = await c.env.DB.prepare(
    "INSERT INTO subjects (term, scheme, authority_uri) VALUES (?, ?, ?) RETURNING id",
  ).bind(b.term.trim(), b.scheme || null, b.authority_uri || null).first<{ id: number }>();
  return c.json(row, 201);
});

app.post("/api/records/:id/agents", async (c) => {
  const id = idParam(c);
  const b = await c.req.json<{ agent_id: number; role: string }>();
  if (!id || !(AGENT_ROLES as readonly string[]).includes(b.role)) return c.json({ error: "bad_request" }, 400);
  await c.env.DB.prepare("INSERT OR IGNORE INTO record_agents (record_id, agent_id, role) VALUES (?, ?, ?)").bind(id, b.agent_id, b.role).run();
  return c.json({ ok: true });
});

app.delete("/api/records/:id/agents/:agentId/:role", async (c) => {
  await c.env.DB.prepare("DELETE FROM record_agents WHERE record_id = ? AND agent_id = ? AND role = ?")
    .bind(idParam(c), idParam(c, "agentId"), c.req.param("role")).run();
  return c.json({ ok: true });
});

app.post("/api/records/:id/subjects", async (c) => {
  const id = idParam(c);
  const b = await c.req.json<{ subject_id: number }>();
  if (!id) return c.json({ error: "bad_request" }, 400);
  await c.env.DB.prepare("INSERT OR IGNORE INTO record_subjects (record_id, subject_id) VALUES (?, ?)").bind(id, b.subject_id).run();
  return c.json({ ok: true });
});

app.delete("/api/records/:id/subjects/:subjectId", async (c) => {
  await c.env.DB.prepare("DELETE FROM record_subjects WHERE record_id = ? AND subject_id = ?")
    .bind(idParam(c), idParam(c, "subjectId")).run();
  return c.json({ ok: true });
});

// ---------- digital objects ----------
const MAX_UPLOAD = 95 * 1024 * 1024; // Workers free plan accepts request bodies up to 100 MB.

app.post("/api/records/:id/files", async (c) => {
  const id = idParam(c);
  if (!id) return c.json({ error: "bad_id" }, 400);
  const len = Number(c.req.header("Content-Length") ?? 0);
  if (!len || len > MAX_UPLOAD) return c.json({ error: "bad_size" }, 413);
  const exists = await c.env.DB.prepare("SELECT 1 AS x FROM records WHERE id = ?").bind(id).first();
  if (!exists) return c.json({ error: "not_found" }, 404);
  const rawName = decodeURIComponent(c.req.header("X-Filename") ?? "file");
  const safe = rawName.replace(/[^\p{L}\p{N}._-]+/gu, "_").slice(-120) || "file";
  const mime = c.req.header("Content-Type") ?? "application/octet-stream";
  const key = `records/${id}/${crypto.randomUUID()}-${safe}`;
  // Stream straight into R2: the Worker never buffers the file, so CPU time stays tiny.
  await c.env.FILES.put(key, c.req.raw.body!, { httpMetadata: { contentType: mime } });
  const row = await c.env.DB.prepare(
    `INSERT INTO digital_objects (record_id, position, title, r2_key, mime, size)
     VALUES (?, (SELECT COALESCE(MAX(position), 0) + 1 FROM digital_objects WHERE record_id = ?), ?, ?, ?, ?) RETURNING id`,
  ).bind(id, id, rawName, key, mime, len).first<{ id: number }>();
  return c.json(row, 201);
});

app.post("/api/records/:id/links", async (c) => {
  const id = idParam(c);
  const b = await c.req.json<{ url: string; title?: string }>();
  if (!id || !/^https?:\/\//.test(b.url ?? "")) return c.json({ error: "bad_request" }, 400);
  const row = await c.env.DB.prepare(
    `INSERT INTO digital_objects (record_id, position, title, url)
     VALUES (?, (SELECT COALESCE(MAX(position), 0) + 1 FROM digital_objects WHERE record_id = ?), ?, ?) RETURNING id`,
  ).bind(id, id, b.title || null, b.url).first<{ id: number }>();
  return c.json(row, 201);
});

app.patch("/api/digital-objects/:id", async (c) => {
  const id = idParam(c);
  const b = await c.req.json<{ title?: string | null; published?: boolean }>();
  await c.env.DB.prepare("UPDATE digital_objects SET title = COALESCE(?, title), published = COALESCE(?, published) WHERE id = ?")
    .bind(b.title ?? null, b.published == null ? null : b.published ? 1 : 0, id).run();
  return c.json({ ok: true });
});

app.delete("/api/digital-objects/:id", async (c) => {
  const id = idParam(c);
  const row = await c.env.DB.prepare("DELETE FROM digital_objects WHERE id = ? RETURNING r2_key").bind(id).first<{ r2_key: string | null }>();
  if (row?.r2_key) await c.env.FILES.delete(row.r2_key);
  return c.json({ ok: true });
});

app.get("/files/*", async (c) => {
  const key = decodeURIComponent(c.req.path.slice("/files/".length));
  const obj = await c.env.FILES.get(key);
  if (!obj) return c.notFound();
  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set("ETag", obj.httpEtag);
  headers.set("Cache-Control", "private, max-age=3600");
  return new Response(obj.body, { headers });
});

app.all("/api/*", (c) => c.json({ error: "not_found" }, 404));

export default app;
