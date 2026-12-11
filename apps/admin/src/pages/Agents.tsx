import { Link, useParams } from "react-router";
import { useState } from "react";
import type { Agent, Page, TreeNode } from "@archives-lite/core";
import { AGENT_KINDS, AGENT_KIND_LABELS, AGENT_ROLE_LABELS, label } from "@archives-lite/core";
import { api } from "../api.ts";
import { useData } from "../components/hooks.ts";
import { Field } from "../components/Field.tsx";
import { Pager, useOffset } from "../components/Pager.tsx";
import { ListFilter, listPath, useFilter } from "../components/ListFilter.tsx";
import { lang, t } from "../i18n.ts";

export function AgentForm({ initial, onSaved }: { initial?: Agent; onSaved: (id: number) => void }) {
  const [a, setA] = useState<Partial<Agent>>(initial ?? { kind: "person", name: "" });
  const set = (k: keyof Agent) => (e: { target: { value: string } }) => setA({ ...a, [k]: e.target.value });
  return (
    <form
      className="surface form-grid"
      onSubmit={async (e) => {
        e.preventDefault();
        if (initial) {
          await api.patch(`/api/agents/${initial.id}`, a);
          onSaved(initial.id);
        } else {
          const { id } = await api.post<{ id: number }>("/api/agents", a);
          setA({ kind: a.kind, name: "" });
          onSaved(id);
        }
      }}
    >
      <Field label={t("kind")}>
        <select className="ds-input" value={a.kind} onChange={set("kind")}>
          {AGENT_KINDS.map((k) => <option key={k} value={k}>{label(AGENT_KIND_LABELS, k, lang)}</option>)}
        </select>
      </Field>
      <Field label={t("name")}><input className="ds-input" value={a.name ?? ""} onChange={set("name")} required /></Field>
      <Field label={t("dates")}><input className="ds-input" value={a.dates ?? ""} onChange={set("dates")} /></Field>
      <Field label={t("authority")}><input className="ds-input" value={a.authority_uri ?? ""} onChange={set("authority_uri")} placeholder="https://id.ndl.go.jp/auth/ndlna/…" /></Field>
      <Field label={t("description")} wide><textarea className="ds-input" value={a.description ?? ""} onChange={set("description")} rows={3} /></Field>
      <div className="actions"><button className="ds-btn">{initial ? t("save") : t("create")}</button></div>
    </form>
  );
}

export function AgentsPage() {
  const q = useFilter();
  const [offset, setOffset] = useOffset();
  const { data, reload } = useData<Page<Agent>>(listPath("/api/agents", q, offset));
  return (
    <section>
      <h1 className="ds-page-title">{t("agents")} {data && <span className="ds-count">{data.total.toLocaleString()}</span>}</h1>
      <ListFilter placeholder={t("filterName")} />
      {data && <Pager page={data} onChange={setOffset} />}
      <div className="surface">
      <table className="list">
        <tbody>
          {data?.items.map((a) => (
            <tr key={a.id}>
              <td><small className="lv">{label(AGENT_KIND_LABELS, a.kind, lang)}</small></td>
              <td><Link to={`/agents/${a.id}`}>{a.name}</Link></td>
              <td>{a.dates}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
      {data && <Pager page={data} onChange={setOffset} />}
      <h2 className="ds-block ds-block-title">{t("create")}</h2>
      <AgentForm onSaved={reload} />
    </section>
  );
}

export function AgentPage() {
  const { id } = useParams();
  const [offset, setOffset] = useOffset();
  const { data, reload } = useData<Agent & { records: Page<TreeNode & { role: string }> }>(listPath(`/api/agents/${id}`, "", offset));
  if (!data) return <p className="ds-muted">{t("loading")}</p>;
  return (
    <section>
      <h1 className="ds-page-title">{data.name}</h1>
      <div className="agent-edit"><AgentForm key={data.id} initial={data} onSaved={reload} /></div>
      <h2 className="ds-block ds-block-title">{t("linkedRecords")} <span className="ds-count">{data.records.total.toLocaleString()}</span></h2>
      <Pager page={data.records} onChange={setOffset} />
      <ul className="plain surface">
        {data.records.items.map((r) => (
          <li key={`${r.id}-${r.role}`}>
            <small className="lv">{label(AGENT_ROLE_LABELS, r.role, lang)}</small> <Link to={`/records/${r.id}`}>{r.title}</Link>
          </li>
        ))}
      </ul>
      <Pager page={data.records} onChange={setOffset} />
    </section>
  );
}
