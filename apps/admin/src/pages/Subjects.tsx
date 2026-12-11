import { Link, useParams } from "react-router";
import { useState } from "react";
import type { Page, Subject, TreeNode } from "@archives-lite/core";
import { api } from "../api.ts";
import { useData } from "../components/hooks.ts";
import { Field } from "../components/Field.tsx";
import { Pager, useOffset } from "../components/Pager.tsx";
import { ListFilter, listPath, useFilter } from "../components/ListFilter.tsx";
import { t } from "../i18n.ts";

export function SubjectsPage() {
  const q = useFilter();
  const [offset, setOffset] = useOffset();
  const { data, reload } = useData<Page<Subject>>(listPath("/api/subjects", q, offset));
  const [s, setS] = useState({ term: "", scheme: "", authority_uri: "" });
  return (
    <section>
      <h1 className="ds-page-title">{t("subjects")} {data && <span className="ds-count">{data.total.toLocaleString()}</span>}</h1>
      <ListFilter placeholder={t("term")} />
      {data && <Pager page={data} onChange={setOffset} />}
      <div className="surface">
      <table className="list">
        <tbody>
          {data?.items.map((x) => (
            <tr key={x.id}>
              <td><Link to={`/subjects/${x.id}`}>{x.term}</Link></td>
              <td>{x.scheme}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
      {data && <Pager page={data} onChange={setOffset} />}
      <h2 className="ds-block-title ds-block">{t("create")}</h2>
      <form
        className="surface form-grid"
        onSubmit={async (e) => {
          e.preventDefault();
          await api.post("/api/subjects", s);
          setS({ term: "", scheme: s.scheme, authority_uri: "" });
          reload();
        }}
      >
        <Field label={t("term")}><input className="ds-input" value={s.term} onChange={(e) => setS({ ...s, term: e.target.value })} required /></Field>
        <Field label={t("scheme")}><input className="ds-input" value={s.scheme} onChange={(e) => setS({ ...s, scheme: e.target.value })} placeholder="NDLSH" /></Field>
        <Field label={t("authority")}><input className="ds-input" value={s.authority_uri} onChange={(e) => setS({ ...s, authority_uri: e.target.value })} /></Field>
        <div className="actions"><button className="ds-btn">{t("create")}</button></div>
      </form>
    </section>
  );
}

export function SubjectPage() {
  const { id } = useParams();
  const [offset, setOffset] = useOffset();
  const { data } = useData<Subject & { records: Page<TreeNode> }>(listPath(`/api/subjects/${id}`, "", offset));
  if (!data) return <p className="ds-muted">{t("loading")}</p>;
  return (
    <section>
      <h1 className="ds-page-title">{data.term}</h1>
      <p className="ds-page-meta">{data.scheme} {data.authority_uri && <a href={data.authority_uri}>{data.authority_uri}</a>}</p>
      <h2 className="ds-block ds-block-title">{t("linkedRecords")} <span className="ds-count">{data.records.total.toLocaleString()}</span></h2>
      <Pager page={data.records} onChange={setOffset} />
      <ul className="plain surface">
        {data.records.items.map((r) => <li key={r.id}><Link to={`/records/${r.id}`}>{r.title}</Link></li>)}
      </ul>
      <Pager page={data.records} onChange={setOffset} />
    </section>
  );
}
