import { useSearchParams } from "react-router";
import type { Page } from "@archives-lite/core";
import { t } from "../i18n.ts";

/** Current offset for a list whose position is kept in the URL (`?<key>=…`), so Back returns to the same page. */
export function useOffset(key = "offset"): [number, (n: number) => void] {
  const [params, setParams] = useSearchParams();
  const offset = Math.max(0, Number(params.get(key)) || 0);
  const set = (n: number) =>
    setParams(
      (p) => {
        const next = new URLSearchParams(p);
        if (n > 0) next.set(key, String(n));
        else next.delete(key);
        return next;
      },
      { replace: false },
    );
  return [offset, set];
}

const fmt = (n: number) => n.toLocaleString();

/** "101–200 / 1,644" with previous / next buttons. Hidden when everything fits on one page. */
export function Pager({ page, onChange }: { page: Page<unknown>; onChange: (offset: number) => void }) {
  const { offset, limit, total, items } = page;
  if (total <= limit && offset === 0) return null;
  const last = Math.max(0, Math.floor((total - 1) / limit) * limit);
  return (
    <nav className="pager" aria-label={t("pages")}>
      <button type="button" className="ds-btn ds-btn--secondary ds-btn--sm" disabled={offset === 0} onClick={() => onChange(0)}>«</button>
      <button type="button" className="ds-btn ds-btn--secondary ds-btn--sm" disabled={offset === 0} onClick={() => onChange(Math.max(0, offset - limit))}>{t("prev")}</button>
      <span className="ds-muted">
        {items.length ? `${fmt(offset + 1)}–${fmt(offset + items.length)}` : "0"} / {fmt(total)}
      </span>
      <button type="button" className="ds-btn ds-btn--secondary ds-btn--sm" disabled={offset + limit >= total} onClick={() => onChange(offset + limit)}>{t("next")}</button>
      <button type="button" className="ds-btn ds-btn--secondary ds-btn--sm" disabled={offset >= last} onClick={() => onChange(last)}>»</button>
    </nav>
  );
}
