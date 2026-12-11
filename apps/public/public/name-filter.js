// Filter box of the agents and subjects indexes (src/components/NameIndex.astro).
// The names come from <base>names.json, fetched on first use. The query is kept in the hash
// (#q=...), so the page has no query string and a filtered list can be linked or reloaded.
// Without JavaScript the box stays hidden and the paged list is all there is.
(() => {
  const form = document.getElementById("name-filter");
  if (!form) return;
  const input = form.querySelector("input");
  const status = document.getElementById("name-filter-status");
  const resultsBox = document.getElementById("name-filter-results");
  const results = resultsBox.querySelector("ul");
  const paged = document.getElementById("name-index");
  const SITE_BASE = document.documentElement.dataset.base || ""; // sub-path of the site, set by Base.astro
  const base = form.dataset.base; // site path of the index, e.g. /agents/
  const MAX = 200; // rows shown at once
  let names = null;

  const norm = (s) => s.normalize("NFKC").toLowerCase();
  const load = () =>
    (names ??= fetch(`${SITE_BASE}${base}names.json`).then((r) => {
      if (!r.ok) throw new Error(r.status);
      return r.json();
    }).then((rows) => rows.map(([id, name, meta]) => ({ id, name, meta, key: norm(name) }))));

  async function show(q) {
    const words = norm(q).split(/\s+/).filter(Boolean);
    if (!words.length) {
      resultsBox.hidden = status.hidden = true;
      paged.hidden = false;
      return;
    }
    let rows;
    try {
      rows = await load();
    } catch {
      status.textContent = "名前の一覧を読み込めませんでした。";
      status.hidden = false;
      return;
    }
    if (norm(input.value).split(/\s+/).filter(Boolean).join(" ") !== words.join(" ")) return; // typed on
    const hits = rows.filter((r) => words.every((w) => r.key.includes(w)));
    results.textContent = "";
    for (const r of hits.slice(0, MAX)) {
      const li = document.createElement("li");
      const a = document.createElement("a");
      a.href = `${SITE_BASE}${base}${r.id}/`;
      a.textContent = r.name;
      const m = document.createElement("span");
      m.className = "meta";
      m.textContent = r.meta;
      li.append(a, m);
      results.append(li);
    }
    status.textContent = hits.length > MAX ? `${hits.length} 件（はじめの ${MAX} 件を表示）` : `${hits.length} 件`;
    status.hidden = resultsBox.hidden = false;
    paged.hidden = true;
  }

  const fromHash = () => {
    const m = /^#q=(.*)$/.exec(location.hash);
    return m ? decodeURIComponent(m[1]) : "";
  };

  let timer;
  input.addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const q = input.value.trim();
      history.replaceState(null, "", q ? `#q=${encodeURIComponent(q)}` : location.pathname);
      show(q);
    }, 150);
  });
  form.hidden = false;
  const q = fromHash();
  if (q) {
    input.value = q;
    show(q);
  }
})();
