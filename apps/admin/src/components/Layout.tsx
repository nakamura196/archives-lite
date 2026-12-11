import { NavLink, Outlet, useNavigate } from "react-router";
import { useState } from "react";
import { t, lang, setLang } from "../i18n.ts";
import { useData } from "./hooks.ts";

export function Layout() {
  const nav = useNavigate();
  const [q, setQ] = useState("");
  const me = useData<{ user: string; agency: string }>("/api/me");
  return (
    <div className="app">
      <header className="ds-header">
        <div className="ds-header__inner admin-bar">
          <NavLink to="/" className="ds-header__brand">{t("appName")}</NavLink>
          <nav className="ds-header__nav">
            <NavLink to="/" end className="ds-header__nav-link">{t("collections")}</NavLink>
            <NavLink to="/agents" className="ds-header__nav-link">{t("agents")}</NavLink>
            <NavLink to="/subjects" className="ds-header__nav-link">{t("subjects")}</NavLink>
            <NavLink to="/repositories" className="ds-header__nav-link">{t("repositories")}</NavLink>
          </nav>
          <form
            className="admin-search"
            onSubmit={(e) => {
              e.preventDefault();
              if (q.trim()) nav(`/search?q=${encodeURIComponent(q.trim())}`);
            }}
          >
            <input className="ds-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("searchPlaceholder")} />
            <button className="ds-btn ds-btn--secondary ds-btn--sm">{t("search")}</button>
          </form>
          <span className="ds-header__actions admin-me">
            <span className="ds-muted">{me.data?.agency} · {me.data?.user}</span>
            <button className="link-btn" onClick={() => setLang(lang === "ja" ? "en" : "ja")}>{lang === "ja" ? "EN" : "日本語"}</button>
          </span>
        </div>
      </header>
      <main className="ds-container admin-main">
        {me.error && <p className="ds-error">{t("error")}: {me.error}</p>}
        <Outlet />
      </main>
    </div>
  );
}
