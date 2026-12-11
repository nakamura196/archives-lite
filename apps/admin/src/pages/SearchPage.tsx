import { Link, useSearchParams } from "react-router";
import type { TreeNode } from "@archives-lite/core";
import { LEVEL_LABELS, label } from "@archives-lite/core";
import { useData } from "../components/hooks.ts";
import { lang, t } from "../i18n.ts";

type Hit = TreeNode & { root_id: number; root_title: string };

export function SearchPage() {
  const [params] = useSearchParams();
  const q = params.get("q") ?? "";
  const { data, error } = useData<Hit[]>(q ? `/api/search?q=${encodeURIComponent(q)}&limit=200` : null);
  return (
    <section>
      <h1 className="ds-page-title">{t("search")}: {q}</h1>
      {error && <p className="ds-error">{error}</p>}
      {data && !data.length && <p className="ds-muted">{t("noResults")}</p>}
      <div className="surface">
      <table className="list">
        <tbody>
          {data?.map((h) => (
            <tr key={h.id}>
              <td><small className="lv">{label(LEVEL_LABELS, h.level, lang)}</small></td>
              <td><Link to={`/records/${h.id}`}>{h.title}</Link></td>
              <td>{h.date_expression}</td>
              <td><small>{h.root_id !== h.id ? h.root_title : ""}</small></td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </section>
  );
}
