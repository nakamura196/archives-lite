import { Link, useNavigate, useParams } from "react-router";
import { useEffect, useState } from "react";
import type { Agent, AgentRole, EditableField, Page, RecordDetail, Subject, TreeNode } from "@archives-lite/core";
import {
  AGENT_ROLES,
  AGENT_ROLE_LABELS,
  EDITABLE_FIELDS,
  FIELD_LABELS,
  LEVELS,
  LEVEL_LABELS,
  label,
  parseDateRange,
  toEad3,
} from "@archives-lite/core";
import type { Ead3Input } from "@archives-lite/core";
import { api, ApiError } from "../api.ts";
import { useData } from "../components/hooks.ts";
import { Tree } from "../components/Tree.tsx";
import { Field } from "../components/Field.tsx";
import { Pager, useOffset } from "../components/Pager.tsx";
import { lang, t } from "../i18n.ts";
import type { RepositoryRow } from "./Repositories.tsx";

const LONG_FIELDS: EditableField[] = [
  "scope_content",
  "arrangement",
  "custodial_history",
  "access_conditions",
  "reproduction_conditions",
  "notes",
];

export function RecordPage() {
  const { id: idStr } = useParams();
  const id = Number(idStr);
  const { data: rec, error, reload } = useData<RecordDetail>(`/api/records/${id}`);
  const [treeVersion, setTreeVersion] = useState(0);
  const refresh = () => {
    reload();
    setTreeVersion((v) => v + 1);
  };
  if (error) return <p className="ds-error">{error}</p>;
  if (!rec || rec.id !== id) return <p className="ds-muted">{t("loading")}</p>;
  const rootId = rec.root_id ?? rec.id;
  return (
    <div className="split">
      <aside>
        <Tree rootId={rootId} currentId={rec.id} openIds={[...rec.ancestors.map((a) => a.id), rec.id]} version={treeVersion} />
      </aside>
      <section>
        <nav className="crumbs">
          {rec.ancestors.map((a) => (
            <span key={a.id}>
              <Link to={`/records/${a.id}`}>{a.title}</Link> ›{" "}
            </span>
          ))}
        </nav>
        <h1 className="ds-page-title">{rec.title}</h1>
        <p className="ds-page-meta">
          {label(LEVEL_LABELS, rec.level, lang)}
          {rec.identifier && <> ・ <code>{rec.identifier}</code></>} ・ ID: {rec.id}
          {rec.repository && <> ・ <Link to={`/?repo=${rec.repository.id}`}>{rec.repository.name}</Link></>}
        </p>
        {rec.public_block && (
          <p className="notice">
            {rec.public_block.by === "repository" ? (
              <>{t("hiddenByRepository")}（<Link to="/repositories">{rec.public_block.repository.name}</Link>）</>
            ) : (
              <>{t("hiddenByAncestor")}（<Link to={`/records/${rec.public_block.id}`}>{rec.public_block.title}</Link>）</>
            )}
          </p>
        )}
        <RecordForm key={`${rec.id}-${rec.updated_at}`} rec={rec} onSaved={refresh} />
        <Children rec={rec} onChanged={refresh} />
        <Links rec={rec} onChanged={reload} />
        <Files rec={rec} onChanged={reload} />
        <PublishTree rec={rec} onChanged={refresh} />
        <Tools rec={rec} onChanged={refresh} />
      </section>
    </div>
  );
}

function RecordForm({ rec, onSaved }: { rec: RecordDetail; onSaved: () => void }) {
  const [v, setV] = useState<Record<string, unknown>>(() =>
    Object.fromEntries(EDITABLE_FIELDS.map((f) => [f, rec[f] ?? ""])),
  );
  const [msg, setMsg] = useState("");
  const set = (f: EditableField) => (e: { target: { value: string } }) => setV({ ...v, [f]: e.target.value });
  const input = (f: EditableField) => (
    <Field key={f} label={label(FIELD_LABELS, f, lang)} wide={LONG_FIELDS.includes(f)}>
      {LONG_FIELDS.includes(f) ? (
        <textarea className="ds-input" value={String(v[f] ?? "")} onChange={set(f)} rows={4} />
      ) : (
        <input className="ds-input" value={String(v[f] ?? "")} onChange={set(f)} required={f === "title"} />
      )}
    </Field>
  );
  return (
    <form
      className="surface form-grid"
      onSubmit={async (e) => {
        e.preventDefault();
        try {
          await api.patch(`/api/records/${rec.id}`, v);
          setMsg(t("saved"));
          onSaved();
        } catch (err) {
          setMsg(`${t("error")}: ${(err as Error).message}`);
        }
      }}
    >
      <Field label={label(FIELD_LABELS, "level", lang)}>
        <select className="ds-input" value={String(v.level)} onChange={set("level")}>
          {LEVELS.map((l) => (
            <option key={l} value={l}>{label(LEVEL_LABELS, l, lang)}</option>
          ))}
        </select>
      </Field>
      {input("identifier")}
      <Field label={label(FIELD_LABELS, "title", lang)} wide>
        <input className="ds-input" value={String(v.title ?? "")} onChange={set("title")} required />
      </Field>
      <Field label={label(FIELD_LABELS, "date_expression", lang)}>
        <input
          className="ds-input"
          value={String(v.date_expression ?? "")}
          onChange={set("date_expression")}
          onBlur={() => {
            // Fill the normalised bounds from the expression when they are still empty.
            if (!v.date_begin && !v.date_end) {
              const r = parseDateRange(String(v.date_expression ?? ""));
              if (r.begin || r.end) setV({ ...v, date_begin: r.begin ?? "", date_end: r.end ?? "" });
            }
          }}
          placeholder="1909 / 1886-08/1975-03"
        />
      </Field>
      {input("date_begin")}
      {input("date_end")}
      {input("extent")}
      {input("creator_note")}
      {LONG_FIELDS.map(input)}
      <label className="check wide">
        <input type="checkbox" checked={!!Number(v.published)} onChange={(e) => setV({ ...v, published: e.target.checked ? 1 : 0 })} />
        {label(FIELD_LABELS, "published", lang)}
      </label>
      <div className="actions">
        <button className="ds-btn">{t("save")}</button> <span className="msg">{msg}</span>
      </div>
    </form>
  );
}

function Children({ rec, onChanged }: { rec: RecordDetail; onChanged: () => void }) {
  const [offset, setOffset] = useOffset();
  const { data, reload } = useData<Page<TreeNode & { child_count: number }>>(
    `/api/records/${rec.id}/children?offset=${offset}&v=${rec.updated_at}`,
  );
  const [title, setTitle] = useState("");
  const [level, setLevel] = useState<string>(rec.level === "fonds" || rec.level === "collection" ? "series" : "item");
  const nav = useNavigate();
  const move = async (childId: number, index: number) => {
    await api.post(`/api/records/${childId}/move`, { parent_id: rec.id, index });
    reload();
    onChanged();
  };
  return (
    <div className="ds-block">
      <h2 className="ds-block-title">{t("children")} <span className="ds-count">{(data?.total ?? rec.child_count).toLocaleString()}</span></h2>
      {data && <Pager page={data} onChange={setOffset} />}
      <div className="surface">
      <table className="list">
        <tbody>
          {data?.items.map((c, i) => (
            <tr key={c.id}>
              <td><small className="lv">{label(LEVEL_LABELS, c.level, lang)}</small></td>
              <td>{c.identifier}</td>
              <td>
                <Link to={`/records/${c.id}`}>{c.title}</Link>
                {!c.published && <small className="unpub"> {t("unpublished")}</small>}
              </td>
              <td>{c.date_expression}</td>
              <td className="nowrap">
                <button className="ds-btn ds-btn--secondary ds-btn--sm" disabled={data.offset + i === 0} onClick={() => move(c.id, data.offset + i - 1)}>{t("moveUp")}</button>
                <button className="ds-btn ds-btn--secondary ds-btn--sm" disabled={data.offset + i === data.total - 1} onClick={() => move(c.id, data.offset + i + 1)}>{t("moveDown")}</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
      {data && <Pager page={data} onChange={setOffset} />}
      <form
        className="inline"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!title.trim()) return;
          const { id } = await api.post<{ id: number }>("/api/records", { parent_id: rec.id, level, title });
          setTitle("");
          onChanged();
          nav(`/records/${id}`);
        }}
      >
        <select className="ds-input" value={level} onChange={(e) => setLevel(e.target.value)}>
          {LEVELS.map((l) => <option key={l} value={l}>{label(LEVEL_LABELS, l, lang)}</option>)}
        </select>
        <input className="ds-input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t("title")} />
        <button className="ds-btn ds-btn--secondary">{t("addChild")}</button>
      </form>
    </div>
  );
}

function Links({ rec, onChanged }: { rec: RecordDetail; onChanged: () => void }) {
  const [agentQ, setAgentQ] = useState("");
  const [agentHits, setAgentHits] = useState<Agent[]>([]);
  const [role, setRole] = useState<AgentRole>("creator");
  const [subjQ, setSubjQ] = useState("");
  const [subjHits, setSubjHits] = useState<Subject[]>([]);
  useEffect(() => {
    if (!agentQ.trim()) return setAgentHits([]);
    const h = setTimeout(() => api.get<Page<Agent>>(`/api/agents?limit=20&q=${encodeURIComponent(agentQ)}`).then((p) => setAgentHits(p.items)), 250);
    return () => clearTimeout(h);
  }, [agentQ]);
  useEffect(() => {
    if (!subjQ.trim()) return setSubjHits([]);
    const h = setTimeout(() => api.get<Page<Subject>>(`/api/subjects?limit=20&q=${encodeURIComponent(subjQ)}`).then((p) => setSubjHits(p.items)), 250);
    return () => clearTimeout(h);
  }, [subjQ]);
  return (
    <div className="ds-block two">
      <div>
        <h2 className="ds-block-title">{t("agents")} <span className="ds-count">{rec.agents.length}</span></h2>
        <ul className="plain">
          {rec.agents.map((a) => (
            <li key={`${a.id}-${a.role}`}>
              <small className="lv">{label(AGENT_ROLE_LABELS, a.role, lang)}</small> <Link to={`/agents/${a.id}`}>{a.name}</Link>{" "}
              <button className="link-btn" onClick={async () => { await api.del(`/api/records/${rec.id}/agents/${a.id}/${a.role}`); onChanged(); }}>{t("unlink")}</button>
            </li>
          ))}
        </ul>
        <div className="inline">
          <select className="ds-input" value={role} onChange={(e) => setRole(e.target.value as AgentRole)}>
            {AGENT_ROLES.map((r) => <option key={r} value={r}>{label(AGENT_ROLE_LABELS, r, lang)}</option>)}
          </select>
          <input className="ds-input" value={agentQ} onChange={(e) => setAgentQ(e.target.value)} placeholder={t("name")} />
        </div>
        <ul className="hits">
          {agentHits.map((a) => (
            <li key={a.id}>
              <button className="link-btn" onClick={async () => { await api.post(`/api/records/${rec.id}/agents`, { agent_id: a.id, role }); setAgentQ(""); onChanged(); }}>
                + {a.name} {a.dates && `(${a.dates})`}
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div>
        <h2 className="ds-block-title">{t("subjects")} <span className="ds-count">{rec.subjects.length}</span></h2>
        <ul className="plain">
          {rec.subjects.map((s) => (
            <li key={s.id}>
              <Link to={`/subjects/${s.id}`}>{s.term}</Link>{" "}
              <button className="link-btn" onClick={async () => { await api.del(`/api/records/${rec.id}/subjects/${s.id}`); onChanged(); }}>{t("unlink")}</button>
            </li>
          ))}
        </ul>
        <input className="ds-input" value={subjQ} onChange={(e) => setSubjQ(e.target.value)} placeholder={t("term")} />
        <ul className="hits">
          {subjHits.map((s) => (
            <li key={s.id}>
              <button className="link-btn" onClick={async () => { await api.post(`/api/records/${rec.id}/subjects`, { subject_id: s.id }); setSubjQ(""); onChanged(); }}>
                + {s.term}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function Files({ rec, onChanged }: { rec: RecordDetail; onChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  const [url, setUrl] = useState("");
  return (
    <div className="ds-block">
      <h2 className="ds-block-title">{t("files")} <span className="ds-count">{rec.digital_objects.length}</span></h2>
      <div className="thumbs">
        {rec.digital_objects.map((d) => {
          const href = d.r2_key ? `/files/${encodeURIComponent(d.r2_key)}` : d.url!;
          return (
            <figure key={d.id}>
              {d.mime?.startsWith("image/") ? (
                <a href={href} target="_blank" rel="noreferrer"><img src={href} alt={d.title ?? ""} loading="lazy" /></a>
              ) : (
                <a href={href} target="_blank" rel="noreferrer">{d.title ?? d.url}</a>
              )}
              <figcaption>
                {d.title}
                <label className="check">
                  <input type="checkbox" checked={!!d.published} onChange={async (e) => { await api.patch(`/api/digital-objects/${d.id}`, { published: e.target.checked }); onChanged(); }} />
                  {label(FIELD_LABELS, "published", lang)}
                </label>
                <button className="link-btn" onClick={async () => { if (confirm(t("confirmDelete"))) { await api.del(`/api/digital-objects/${d.id}`); onChanged(); } }}>{t("delete")}</button>
              </figcaption>
            </figure>
          );
        })}
      </div>
      <label className="upload surface">
        <span className="ds-label">{t("upload")}</span>
        <input
          type="file"
          multiple
          disabled={busy}
          onChange={async (e) => {
            const files = [...(e.target.files ?? [])];
            setBusy(true);
            try {
              for (const f of files) await api.upload(rec.id, f);
            } finally {
              setBusy(false);
              e.target.value = "";
              onChanged();
            }
          }}
        />
      </label>
      <form
        className="inline"
        onSubmit={async (e) => {
          e.preventDefault();
          await api.post(`/api/records/${rec.id}/links`, { url });
          setUrl("");
          onChanged();
        }}
      >
        <input className="ds-input" type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…/manifest.json" />
        <button className="ds-btn ds-btn--secondary">{t("addLink")}</button>
      </form>
    </div>
  );
}

/**
 * Publish or unpublish the record and everything below it. The first click asks the server how many
 * records would change (nothing is written); the second click writes.
 */
function PublishTree({ rec, onChanged }: { rec: RecordDetail; onChanged: () => void }) {
  const [plan, setPlan] = useState<{ published: boolean; total: number; changed: number } | null>(null);
  const [msg, setMsg] = useState("");
  const ask = async (published: boolean) => {
    setMsg("");
    const r = await api.post<{ total: number; changed: number }>(`/api/records/${rec.id}/publish-tree`, { published, dry_run: true });
    if (!r.changed) {
      setPlan(null);
      setMsg(t("treeNoChange"));
    } else setPlan({ published, ...r });
  };
  if (rec.child_count === 0) return null;
  return (
    <div className="ds-block tools">
      {plan ? (
        <span className="confirm-box">
          <strong>{plan.published ? t("publishTree") : t("unpublishTree")}</strong>：{plan.changed.toLocaleString()} {t("treeWillChange")}{" "}
          {plan.total.toLocaleString()} {t("treeWillChangeEnd")}{" "}
          <button
            className="ds-btn ds-btn--sm"
            onClick={async () => {
              const r = await api.post<{ changed: number }>(`/api/records/${rec.id}/publish-tree`, { published: plan.published });
              setPlan(null);
              setMsg(`${r.changed.toLocaleString()} ${t("treeChanged")}`);
              onChanged();
            }}
          >
            {t("confirm")}
          </button>
          <button className="link-btn" onClick={() => setPlan(null)}>{t("cancel")}</button>
        </span>
      ) : (
        <>
          <button className="ds-btn ds-btn--secondary" onClick={() => ask(true)}>{t("publishTree")}</button>
          <button className="ds-btn ds-btn--secondary" onClick={() => ask(false)}>{t("unpublishTree")}</button>
        </>
      )}
      <span className="msg">{msg}</span>
    </div>
  );
}

/** The repository of a collection (top-level record only). */
function RepositoryPicker({ rec, onChanged }: { rec: RecordDetail; onChanged: () => void }) {
  const { data: repos } = useData<RepositoryRow[]>("/api/repositories");
  if (rec.parent_id !== null || !repos || repos.length < 2) return null;
  return (
    <label className="inline">
      <span className="ds-label">{t("repository")}</span>
      <select
        className="ds-input"
        value={rec.repository_id ?? 0}
        onChange={async (e) => {
          await api.patch(`/api/records/${rec.id}`, { repository_id: Number(e.target.value) });
          onChanged();
        }}
      >
        {repos.map((r) => <option key={r.id} value={r.id}>{r.name}{r.published ? "" : ` · ${t("repoUnpublished")}`}</option>)}
      </select>
    </label>
  );
}

function Tools({ rec, onChanged }: { rec: RecordDetail; onChanged: () => void }) {
  const nav = useNavigate();
  const [target, setTarget] = useState("");
  const [msg, setMsg] = useState("");
  return (
    <div className="ds-block tools">
      <RepositoryPicker rec={rec} onChanged={onChanged} />
      <button
        className="ds-btn ds-btn--secondary"
        onClick={async () => {
          // EAD3 is assembled in the browser, not in the Worker (CPU budget).
          const data = await api.get<Omit<Ead3Input, "agencyName"> & { agency: string }>(`/api/records/${rec.id}/subtree`);
          const xml = toEad3({ ...data, agencyName: data.agency });
          const a = document.createElement("a");
          a.href = URL.createObjectURL(new Blob([xml], { type: "application/xml" }));
          a.download = `${rec.identifier || `record-${rec.id}`}.ead3.xml`;
          a.click();
          URL.revokeObjectURL(a.href);
        }}
      >
        {t("exportEad")}
      </button>
      <form
        className="inline"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await api.post(`/api/records/${rec.id}/move`, { parent_id: target.trim() ? Number(target) : null, index: 1e9 });
            setMsg("");
            onChanged();
          } catch (err) {
            setMsg((err as Error).message);
          }
        }}
      >
        <input className="ds-input" value={target} onChange={(e) => setTarget(e.target.value)} placeholder={`${t("moveTo")} ${t("moveToTop")}`} />
        <button className="ds-btn ds-btn--secondary">{t("move")}</button> <span className="msg">{msg}</span>
      </form>
      <button
        className="ds-btn btn-danger"
        onClick={async () => {
          if (!confirm(t("confirmDelete"))) return;
          try {
            await api.del(`/api/records/${rec.id}`);
            nav(rec.parent_id ? `/records/${rec.parent_id}` : "/");
          } catch (err) {
            alert(err instanceof ApiError && err.code === "has_children" ? t("hasChildren") : (err as Error).message);
          }
        }}
      >
        {t("delete")}
      </button>
    </div>
  );
}
