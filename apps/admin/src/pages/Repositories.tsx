import { Link } from "react-router";
import { useState } from "react";
import type { Repository } from "@archives-lite/core";
import { api, ApiError } from "../api.ts";
import { useData } from "../components/hooks.ts";
import { Field } from "../components/Field.tsx";
import { FIELD_LABELS, label } from "@archives-lite/core";
import { lang, t } from "../i18n.ts";

export type RepositoryRow = Repository & { collection_count: number };

/** Repositories and their public switch (ArchivesSpace: repository "publish"). */
export function RepositoriesPage() {
  const { data, error, reload } = useData<RepositoryRow[]>("/api/repositories");
  const [n, setN] = useState({ code: "", name: "" });
  const [msg, setMsg] = useState("");
  return (
    <section>
      <h1 className="ds-page-title">{t("repositories")} {data && <span className="ds-count">{data.length}</span>}</h1>
      <p className="ds-muted">{t("repoHint")}</p>
      {error && <p className="ds-error">{error}</p>}
      <div className="surface">
        <table className="list">
          <thead>
            <tr>
              <th>{t("code")}</th>
              <th>{t("name")}</th>
              <th className="num">{t("collectionCount")}</th>
              <th>{label(FIELD_LABELS, "published", lang)}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {data?.map((r) => <RepositoryRowView key={`${r.id}-${r.code}-${r.name}-${r.published}`} repo={r} onChanged={reload} />)}
          </tbody>
        </table>
      </div>
      <h2 className="ds-block-title ds-block">{t("newRepository")}</h2>
      <form
        className="surface form-grid"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await api.post("/api/repositories", n);
            setN({ code: "", name: "" });
            setMsg("");
            reload();
          } catch (err) {
            setMsg((err as Error).message);
          }
        }}
      >
        <Field label={t("code")}><input className="ds-input" value={n.code} onChange={(e) => setN({ ...n, code: e.target.value })} pattern="[A-Za-z0-9._\-]{1,40}" placeholder="MAIN" required /></Field>
        <Field label={t("name")}><input className="ds-input" value={n.name} onChange={(e) => setN({ ...n, name: e.target.value })} required /></Field>
        <div className="actions"><button className="ds-btn">{t("create")}</button> <span className="msg">{msg}</span></div>
      </form>
    </section>
  );
}

function RepositoryRowView({ repo, onChanged }: { repo: RepositoryRow; onChanged: () => void }) {
  const [editing, setEditing] = useState(false);
  const [v, setV] = useState({ code: repo.code, name: repo.name });
  // The public switch asks for a second click instead of a browser dialog, and says what will happen.
  const [asking, setAsking] = useState(false);
  const [msg, setMsg] = useState("");
  const save = async (patch: Partial<Repository>) => {
    try {
      await api.patch(`/api/repositories/${repo.id}`, { code: repo.code, name: repo.name, published: !!repo.published, ...patch });
      onChanged();
    } catch (err) {
      setMsg((err as Error).message);
    }
  };
  return (
    <tr>
      {editing ? (
        <>
          <td><input className="ds-input" value={v.code} onChange={(e) => setV({ ...v, code: e.target.value })} /></td>
          <td><input className="ds-input" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></td>
        </>
      ) : (
        <>
          <td><code>{repo.code}</code></td>
          <td><Link to={`/?repo=${repo.id}`}>{repo.name}</Link></td>
        </>
      )}
      <td className="num">{repo.collection_count.toLocaleString()}</td>
      <td>
        {repo.published ? <span className="pub">{t("repoPublished")}</span> : <small className="unpub">{t("repoUnpublished")}</small>}
      </td>
      <td className="repo-actions">
        {editing ? (
          <>
            <button className="ds-btn ds-btn--sm" onClick={() => save(v).then(() => setEditing(false))}>{t("save")}</button>
            <button className="link-btn" onClick={() => setEditing(false)}>{t("cancel")}</button>
          </>
        ) : asking ? (
          <span className="confirm-box">
            {repo.published ? t("confirmRepoPrivate") : t("confirmRepoPublic")}{" "}
            <button className="ds-btn ds-btn--sm" onClick={() => save({ published: repo.published ? 0 : 1 })}>{t("confirm")}</button>
            <button className="link-btn" onClick={() => setAsking(false)}>{t("cancel")}</button>
          </span>
        ) : (
          <>
            <button className="ds-btn ds-btn--secondary ds-btn--sm" onClick={() => setAsking(true)}>
              {repo.published ? t("makePrivate") : t("makePublic")}
            </button>
            <button className="link-btn" onClick={() => setEditing(true)}>{t("edit")}</button>
            {repo.collection_count === 0 && (
              <button
                className="link-btn"
                onClick={async () => {
                  try {
                    await api.del(`/api/repositories/${repo.id}`);
                    onChanged();
                  } catch (err) {
                    setMsg(err instanceof ApiError && err.code === "has_collections" ? t("hasCollections") : (err as Error).message);
                  }
                }}
              >
                {t("delete")}
              </button>
            )}
          </>
        )}
        {msg && <span className="msg"> {msg}</span>}
      </td>
    </tr>
  );
}
