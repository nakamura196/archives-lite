import { Link, useNavigate, useSearchParams } from "react-router";
import { useState } from "react";
import type { Page, TreeNode } from "@archives-lite/core";
import { LEVEL_LABELS, label } from "@archives-lite/core";
import { api } from "../api.ts";
import { useData } from "../components/hooks.ts";
import { Pager, useOffset } from "../components/Pager.tsx";
import { ListFilter, listPath, useFilter } from "../components/ListFilter.tsx";
import { lang, t } from "../i18n.ts";
import type { RepositoryRow } from "./Repositories.tsx";

type Root = TreeNode & { child_count: number; repository_id: number | null };

export function Home() {
  const q = useFilter();
  const [offset, setOffset] = useOffset();
  const [params, setParams] = useSearchParams();
  const repo = Number(params.get("repo")) || 0;
  const { data, error } = useData<Page<Root>>(listPath("/api/roots", q, offset, repo ? { repo } : {}));
  const { data: repos } = useData<RepositoryRow[]>("/api/repositories");
  const repoById = new Map((repos ?? []).map((r) => [r.id, r]));
  const several = (repos?.length ?? 0) > 1;
  const [title, setTitle] = useState("");
  // New collections go into the repository being viewed, or the first one.
  const [newRepo, setNewRepo] = useState(0);
  const targetRepo = newRepo || repo || repos?.[0]?.id || 0;
  const nav = useNavigate();
  return (
    <section>
      <h1 className="ds-page-title">{t("collections")} {data && <span className="ds-count">{data.total.toLocaleString()}</span>}</h1>
      <div className="inline list-tools">
        {several && (
          <select
            className="ds-input"
            aria-label={t("repository")}
            value={repo}
            onChange={(e) => {
              const next = new URLSearchParams(params);
              next.delete("offset");
              if (Number(e.target.value)) next.set("repo", e.target.value);
              else next.delete("repo");
              setParams(next);
            }}
          >
            <option value={0}>{t("allRepositories")}</option>
            {repos!.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}（{r.collection_count.toLocaleString()}）{r.published ? "" : ` · ${t("repoUnpublished")}`}
              </option>
            ))}
          </select>
        )}
        <ListFilter placeholder={t("filterPlaceholder")} />
      </div>
      {repo > 0 && repoById.get(repo) && !repoById.get(repo)!.published && (
        <p className="notice">{t("hiddenByRepository")}</p>
      )}
      {error && <p className="ds-error">{error}</p>}
      {!data && !error && <p className="ds-muted">{t("loading")}</p>}
      {data && <Pager page={data} onChange={setOffset} />}
      <div className="surface">
      <table className="list">
        <tbody>
          {data?.items.map((r) => {
            const rp = r.repository_id ? repoById.get(r.repository_id) : undefined;
            return (
              <tr key={r.id}>
                <td><small className="lv">{label(LEVEL_LABELS, r.level, lang)}</small></td>
                <td>{r.identifier}</td>
                <td>
                  <Link to={`/records/${r.id}`}>{r.title}</Link>
                  {!r.published && <small className="unpub"> {t("unpublished")}</small>}
                </td>
                {several && !repo && (
                  <td>
                    <small className={rp?.published ? "ds-muted" : "unpub"}>{rp?.code ?? "—"}</small>
                  </td>
                )}
                <td>{r.date_expression}</td>
                <td className="num">{r.child_count}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      </div>
      {data && <Pager page={data} onChange={setOffset} />}
      <div className="ds-block">
      <form
        className="inline"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!title.trim()) return;
          const { id } = await api.post<{ id: number }>("/api/records", { level: "fonds", title, repository_id: targetRepo || undefined });
          nav(`/records/${id}`);
        }}
      >
        {several && (
          <select className="ds-input" aria-label={t("repository")} value={targetRepo} onChange={(e) => setNewRepo(Number(e.target.value))}>
            {repos!.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        )}
        <input className="ds-input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t("title")} />
        <button className="ds-btn">{t("newCollection")}</button>
      </form>
      </div>
    </section>
  );
}
