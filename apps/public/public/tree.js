// Collection tree beside a record page (see src/pages/records/[id].astro).
// Children are fetched per node from /tree/<id>.json (written by src/pages/tree/[id].json.ts)
// only when the node is opened. The path from the collection to this page is opened on load.
// Without JavaScript the box stays hidden and the page still lists its children.
(() => {
  const nav = document.getElementById("tree");
  if (!nav) return;
  const box = nav.querySelector(".tree-body");
  const rootId = Number(nav.dataset.root);
  const pageId = Number(nav.dataset.current);
  const path = nav.dataset.path.split(",").map(Number); // collection ... this page
  const CHUNK = 200; // rows shown at once under one node

  const SITE_BASE = document.documentElement.dataset.base || ""; // sub-path of the site, set by Base.astro
  const cache = new Map();
  const load = (id) => {
    if (!cache.has(id)) {
      cache.set(id, fetch(`${SITE_BASE}/tree/${id}.json`).then((r) => {
        if (!r.ok) throw new Error(r.status);
        return r.json();
      }));
    }
    return cache.get(id);
  };

  const leafPages = nav.dataset.leafPages === "1"; // leaves have pages of their own (data.ts)
  // A record page lists its children CHILD_PAGE per page (src/lib/paging.ts): /records/<id>/page/<n>/.
  const CHILD_PAGE = Number(nav.dataset.childPageSize) || 50;
  const thisPage = Number(nav.dataset.page) || 1;
  const pageOf = (index) => Math.floor(index / CHILD_PAGE) + 1;
  const pageUrl = (id, n) => (n > 1 ? `${SITE_BASE}/records/${id}/page/${n}/` : `${SITE_BASE}/records/${id}/`);
  // index: position among the parent's children, which decides the page that shows a leaf.
  const href = (id, parentId, kids, index) =>
    leafPages || kids > 0 || parentId == null ? `${SITE_BASE}/records/${id}/` : `${pageUrl(parentId, pageOf(index))}#r${id}`;
  const currentLeaf = () => {
    const m = /^#r(\d+)$/.exec(location.hash);
    return m ? Number(m[1]) : null;
  };

  function item(id, parentId, title, level, date, kids, files, index) {
    const li = document.createElement("li");
    li.dataset.id = id;
    const row = document.createElement("div");
    row.className = "tree-row";
    if (kids > 0) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "tree-toggle";
      b.setAttribute("aria-expanded", "false");
      b.setAttribute("aria-label", `${title} の下位`);
      b.addEventListener("click", () => toggle(li, id));
      row.append(b);
    } else {
      const s = document.createElement("span");
      s.className = "tree-spacer";
      row.append(s);
    }
    if (files > 0) {
      // Like ArchivesSpace's image icon: this record has images or files of its own.
      const f = document.createElement("span");
      f.className = "tree-files";
      f.setAttribute("role", "img");
      f.setAttribute("aria-label", `画像・ファイル ${files} 件`);
      f.title = `画像・ファイル ${files} 件`;
      row.append(f);
    }
    const a = document.createElement("a");
    a.href = href(id, parentId, kids, index);
    a.textContent = title;
    row.append(a);
    const meta = [level, date, kids > 0 ? `下位 ${kids}` : ""].filter(Boolean).join(" ・ ");
    if (meta) {
      const m = document.createElement("span");
      m.className = "tree-meta";
      m.textContent = meta;
      row.append(m);
    }
    li.append(row);
    return li;
  }

  /** Show rows[from..to) in ul, with a "show more" button for the rest. */
  function fill(ul, parentId, rows, to) {
    ul.querySelector(":scope > li.tree-more")?.remove();
    const from = ul.querySelectorAll(":scope > li[data-id]").length;
    rows.slice(from, to).forEach(([id, title, level, date, kids, files], i) =>
      ul.append(item(id, parentId, title, level, date, kids, files, from + i)));
    if (to < rows.length) {
      const li = document.createElement("li");
      li.className = "tree-more";
      const b = document.createElement("button");
      b.type = "button";
      b.className = "ds-btn ds-btn--sm";
      b.textContent = `さらに表示（残り ${rows.length - to} 件）`;
      b.addEventListener("click", () => {
        fill(ul, parentId, rows, to + CHUNK);
        ul.querySelector(`:scope > li[data-id="${rows[to][0]}"] > .tree-row > a`)?.focus(); // the button is gone
      });
      li.append(b);
      ul.append(li);
    }
  }

  async function open(li, id, mustShow) {
    const b = li.querySelector(":scope > .tree-row > .tree-toggle");
    if (!b) return null; // no children (a leaf's own page): nothing to fetch
    let ul = li.querySelector(":scope > ul");
    if (!ul) {
      ul = document.createElement("ul");
      li.append(ul);
      try {
        const rows = await load(id);
        const at = mustShow == null ? -1 : rows.findIndex((r) => r[0] === mustShow);
        fill(ul, id, rows, Math.max(CHUNK, at + 1));
      } catch {
        ul.remove();
        return null;
      }
    }
    ul.hidden = false;
    if (b) b.setAttribute("aria-expanded", "true");
    return ul;
  }

  function toggle(li, id) {
    const ul = li.querySelector(":scope > ul");
    if (ul && !ul.hidden) {
      ul.hidden = true;
      li.querySelector(":scope > .tree-row > .tree-toggle").setAttribute("aria-expanded", "false");
    } else open(li, id, null);
  }

  function mark() {
    const leaf = currentLeaf();
    for (const el of box.querySelectorAll("[aria-current]")) el.removeAttribute("aria-current");
    for (const id of leaf ? [pageId, leaf] : [pageId]) {
      const a = box.querySelector(`li[data-id="${id}"] > .tree-row > a`);
      if (a) a.setAttribute("aria-current", id === (leaf ?? pageId) ? "page" : "location");
    }
    const target = box.querySelector('[aria-current="page"]');
    if (target) box.scrollTop = target.offsetTop - box.clientHeight / 3;
  }

  /**
   * A link to a leaf entry made before the children were paged (/records/<id>/#r<leaf>), or one
   * that points at the wrong page: move to the page that holds the entry. True when moving.
   */
  async function toRightPage() {
    const leaf = currentLeaf();
    if (leaf == null || document.getElementById(`r${leaf}`)) return false;
    try {
      const at = (await load(pageId)).findIndex((r) => r[0] === leaf);
      if (at < 0 || pageOf(at) === thisPage) return false;
      location.replace(pageUrl(pageId, pageOf(at)) + location.hash);
      return true;
    } catch {
      return false;
    }
  }

  async function init() {
    if (await toRightPage()) return;
    const top = document.createElement("ul");
    top.className = "tree-top";
    const root = item(rootId, null, nav.dataset.rootTitle, nav.dataset.rootLevel, "", Number(nav.dataset.rootKids), Number(nav.dataset.rootFiles ?? 0));
    top.append(root);
    box.append(top);
    nav.hidden = false;
    // On narrow screens the tree sits above the record; start it closed so the record comes first.
    if (matchMedia("(max-width: 63.99rem)").matches) nav.querySelector("details").open = false;
    // Open the path: the collection, then each ancestor, down to this page (and a leaf in the hash).
    let li = root;
    const chain = [...path];
    const leaf = currentLeaf();
    for (let i = 0; i < chain.length; i++) {
      const next = i + 1 < chain.length ? chain[i + 1] : leaf;
      const ul = await open(li, chain[i], next);
      if (!ul || next == null) break;
      li = ul.querySelector(`:scope > li[data-id="${next}"]`);
      if (!li) break;
    }
    mark();
  }

  window.addEventListener("hashchange", async () => {
    if (await toRightPage()) return;
    const leaf = currentLeaf();
    if (leaf != null && !box.querySelector(`li[data-id="${leaf}"]`)) {
      // A leaf further down the page's own list than the rows shown so far.
      const li = box.querySelector(`li[data-id="${pageId}"]`);
      const ul = li?.querySelector(":scope > ul");
      if (ul) {
        const rows = await load(pageId);
        fill(ul, pageId, rows, rows.findIndex((r) => r[0] === leaf) + 1);
      }
    }
    mark();
  });

  init();
})();
