import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { t } from "../i18n.ts";

/** Filter text kept in the URL as `?q=`; changing it goes back to the first page. */
export function useFilter(): string {
  const [params] = useSearchParams();
  return params.get("q") ?? "";
}

export function ListFilter({ placeholder }: { placeholder: string }) {
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "";
  const [v, setV] = useState(q);
  useEffect(() => setV(q), [q]);
  return (
    <form
      className="inline list-filter"
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        // Keep other filters (such as the repository); a new filter starts at the first page.
        const next = new URLSearchParams(params);
        next.delete("offset");
        if (v.trim()) next.set("q", v.trim());
        else next.delete("q");
        setParams(next);
      }}
    >
      <input className="ds-input" value={v} onChange={(e) => setV(e.target.value)} placeholder={placeholder} aria-label={t("filter")} />
      <button className="ds-btn ds-btn--secondary">{t("filter")}</button>
    </form>
  );
}

/** Build `path?q=…&offset=…` for a paged API call. */
export function listPath(path: string, q: string, offset: number, extra: Record<string, string | number> = {}) {
  const p = new URLSearchParams();
  if (q) p.set("q", q);
  if (offset) p.set("offset", String(offset));
  for (const [k, v] of Object.entries(extra)) p.set(k, String(v));
  const s = p.toString();
  return s ? `${path}${path.includes("?") ? "&" : "?"}${s}` : path;
}
