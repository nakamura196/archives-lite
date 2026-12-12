// Client-side search over the split index in /search-index/ (built by src/lib/search-index.ts).
// The query lives in the URL fragment (#q=...), so search URLs carry no query string.
// Matching is substring-based (like the admin app's trigram index), over the record's own title, date,
// text, identifier and the names and subjects linked to it. Every word must appear, unless the query
// uses OR, -word, "a phrase" or a field (題名:...): see search-query.js.
// Only the shards that can contain every word are downloaded: the key files say which shards
// hold each character (one-character words) or pair of adjacent characters (longer words).
// An empty query lists every record in tree order, PAGE at a time (#q=&p=2); meta.counts says
// which shards hold a page, so only those are downloaded.
// Hits are shown PAGE at a time, and can be narrowed and sorted like ArchivesSpace's results:
//   &in=<record id>      that record and everything below it (the box above a record's children);
//                        a top collection as a facet. With &in set, a facet lists the parts directly below it.
//   &lv= &rp= &ag= &sb=  facets: level label, repository name, agent id, subject id
//   &from= &to=          years; a record is kept when its years overlap the range, so a record
//                        spanning several years is found by each of them (as on /timeline/)
//   &sort=               title, year, id, each with -desc; default: relevance
//   &n=                  rows per page: 20, 50 (default) or 100
//   &inl=                the title of the &in record, sent by the record page; shown until a hit brings the title
// Years without a word read the year files (y<decade>s.json or, for a crowded decade, y<year>.json:
// the records overlapping that decade or year);
// with a word, the cheaper of the decade files and the word's shards (meta has their sizes).
// Other filters without a word need every shard; that is allowed only for small sites (ALL_SHARDS).
// Each shard or decade file brings the ancestors (breadcrumb path, collection facet) and the facet
// names of its own rows, so nothing large is read before the first result (meta.json is a few KB).
import { parseQuery, writeQuery, rowText, compile, matches } from "./search-query.js";

(function () {
  var PAGE = 50; // default rows per page; &n= changes it (PAGES)
  var PAGES = [20, 50, 100];
  var ALL_SHARDS = 4; // largest index searched as a whole for filters without words
  var FACET_SHOWN = 10;
  var FACET_MAX = 100;
  var SITE_BASE = document.documentElement.dataset.base || ""; // sub-path of the site ("" at the root), set by Base.astro
  var BASE = SITE_BASE + "/search-index/";
  var form = document.getElementById("search-form");
  var input = document.getElementById("search-q");
  var status = document.getElementById("search-status");
  var list = document.getElementById("search-results");
  var pager = document.getElementById("search-pager");
  var chips = document.getElementById("search-chips");
  var side = document.getElementById("search-side");
  var refine = document.getElementById("search-refine");
  var sortSel = document.getElementById("search-sort");
  var sizeSel = document.getElementById("search-size");
  var fromIn = document.getElementById("search-from");
  var toIn = document.getElementById("search-to");
  var adv = document.getElementById("search-advanced");
  var advForm = document.getElementById("search-advanced-form");
  var advRows = document.getElementById("search-advanced-rows");
  var advRow = document.getElementById("search-advanced-row");
  var facetsBox = document.getElementById("search-facets");
  var collator = new Intl.Collator("ja", { numeric: true });
  var KEYS = ["q", "in", "inl", "lv", "rp", "ag", "sb", "from", "to", "sort", "n", "p"];
  var FILTERS = ["in", "lv", "rp", "ag", "sb", "from", "to"];
  var pageTitle = document.title;
  var lastPage = null; // page shown last, to scroll back up when it changes
  var meta = null;
  var starts = []; // tree-order position of the first row of each shard
  var tree = {}; // id -> [parent id, title], merged from the files read so far
  var names = { agents: {}, subjects: {}, repos: {} }; // facet labels, merged likewise
  var merged = {}; // file names already merged into tree and names
  var cache = {}; // file name -> promise of its parsed JSON
  var seq = 0; // ignores results of a query that was replaced while loading

  // Must match norm() and hash() in src/lib/search-index.ts.
  // The old->new kanji table comes from meta.json (field "fold"); it is set before the first query.
  var fold = {};
  function setFold(table) {
    var c = Array.from(table || "");
    fold = {};
    for (var i = 0; i + 1 < c.length; i += 2) fold[c[i]] = c[i + 1];
  }
  function norm(s) {
    var t = String(s).normalize("NFKC").toLowerCase(), out = "";
    for (var ch of t) out += Object.prototype.hasOwnProperty.call(fold, ch) ? fold[ch] : ch;
    return out;
  }
  function hash(key) {
    var h = 0x811c9dc5;
    for (var i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 0x01000193);
    return h >>> 0;
  }

  function load(name) {
    if (!cache[name]) {
      cache[name] = fetch(BASE + name + ".json").then(function (res) {
        if (!res.ok) throw new Error(res.status);
        return res.json();
      });
      cache[name].catch(function () { delete cache[name]; });
    }
    return cache[name];
  }

  /** A shard or decade file; its ancestors and names are merged in once. */
  function part(name) {
    return load(name).then(function (p) {
      if (!merged[name]) {
        merged[name] = true;
        Object.assign(tree, p.tree);
        Object.assign(names.agents, p.agents);
        Object.assign(names.subjects, p.subjects);
        Object.assign(names.repos, p.repos);
      }
      return p;
    });
  }

  function keysOf(word) {
    var c = Array.from(word);
    if (c.length === 1) return c;
    var out = [];
    for (var i = 0; i + 1 < c.length; i++) out.push(c[i] + c[i + 1]);
    return out;
  }

  function hasBit(bits, s) {
    var ch = bits.charAt(Math.floor(s / 5));
    return ch !== "" && (parseInt(ch, 32) & (1 << (s % 5))) !== 0;
  }

  /** Shard numbers that may hold a hit: for every group of words, all keys of one of its words.
   *  Excluded words and fields do not narrow the choice. */
  function candidateShards(query) {
    var all = [];
    for (var s = 0; s < meta.shards; s++) all.push(s);
    if (meta.shards === 1) return Promise.resolve(all);
    var keys = {};
    var groups = query.any.map(function (group) {
      return group.map(function (t) {
        // Keys never span white space, so a phrase is looked up by its words.
        var own = [].concat.apply([], t.text.split(" ").map(keysOf));
        own.forEach(function (k) { keys[k] = true; });
        return own;
      });
    });
    keys = Object.keys(keys);
    // load() shares one request among keys that live in the same key file.
    return Promise.all(keys.map(function (k) { return load("k" + (hash(k) % meta.keyFiles)); })).then(function (maps) {
      var bitsOf = {};
      keys.forEach(function (k, i) { bitsOf[k] = maps[i][k]; });
      return all.filter(function (s) {
        return groups.every(function (group) {
          return group.some(function (own) {
            return own.every(function (k) { return bitsOf[k] && hasBit(bitsOf[k], s); });
          });
        });
      });
    });
  }

  function pathOf(parentId) {
    var titles = [];
    var id = parentId;
    while (id != null && tree[id]) {
      titles.unshift(tree[id][1]);
      id = tree[id][0];
    }
    return titles.join(" › ");
  }

  /** Fragment for a state: #q=<query>[&in=...][&p=<page>]; empty values are left out. */
  function hashOf(st) {
    var out = "#q=" + encodeURIComponent(st.q || "");
    KEYS.forEach(function (k) {
      if (k === "q" || st[k] == null || st[k] === "" || (k === "p" && st[k] <= 1)) return;
      out += "&" + k + "=" + encodeURIComponent(st[k]);
    });
    return out;
  }

  /** Copy of a state with some values changed; the page goes back to 1 unless given. */
  function withState(st, change) {
    var out = {};
    KEYS.forEach(function (k) { out[k] = st[k]; });
    out.p = 1;
    for (var k in change) out[k] = change[k];
    if ("in" in change && !("inl" in change)) out.inl = null; // the title belongs to the old scope
    return out;
  }

  function year(v) {
    var n = Number(v);
    return n >= 1 && n <= 9999 ? Math.floor(n) : null;
  }

  /** Query, filters, sort and page from the fragment. */
  function readState() {
    var f;
    if (/^#q=/.test(location.hash)) {
      f = new URLSearchParams(location.hash.slice(1));
    } else {
      // The forms work without JavaScript and send ?q=[&in=]; move them into the fragment.
      f = new URLSearchParams(location.search);
      if (f.get("q") !== null) {
        var moved = { q: f.get("q"), in: Number(f.get("in")) || null, inl: f.get("inl") || null };
        history.replaceState(null, "", location.pathname + hashOf(moved));
      }
    }
    var st = {
      q: f.get("q") || "",
      in: Number(f.get("in")) || null,
      inl: f.get("inl") || "",
      lv: f.get("lv") || "",
      rp: f.get("rp") || "",
      ag: Number(f.get("ag")) || null,
      sb: Number(f.get("sb")) || null,
      from: year(f.get("from")),
      to: year(f.get("to")),
      sort: f.get("sort") || "",
      n: PAGES.indexOf(Number(f.get("n"))) >= 0 && Number(f.get("n")) !== PAGE ? Number(f.get("n")) : null,
      p: Number(f.get("p")) || 1,
    };
    if (st.from && st.to && st.from > st.to) { var t = st.from; st.from = st.to; st.to = t; }
    return st;
  }

  function filtered(st) {
    return FILTERS.some(function (k) { return st[k] != null && st[k] !== ""; });
  }

  /** Top collection a row belongs to (its own id for a collection). */
  function rootOf(r) {
    var id = r[0], up = r[1];
    while (up != null) {
      id = up;
      up = tree[up] ? tree[up][0] : null;
    }
    return id;
  }

  /** True when a row is the record id or lies below it (its ancestors come with the row's file). */
  function under(r, id) {
    if (r[0] === id) return true;
    for (var up = r[1]; up != null; up = tree[up] ? tree[up][0] : null) if (up === id) return true;
    return false;
  }

  /** The part directly below record id that holds a row; null when the row itself sits directly below
   *  (a part is listed only when it has parts of its own, so a flat list gets no facet of single records). */
  function partBelow(r, id) {
    if (r[1] === id) return null;
    var cur = r[0];
    for (var up = r[1]; up != null; cur = up, up = tree[up] ? tree[up][0] : null) if (up === id) return cur;
    return null;
  }

  function highlight(el, text, words) {
    var lower = norm(text);
    var marks = [];
    words.forEach(function (w) {
      var i = lower.indexOf(w);
      // Highlight only when normalisation kept the length (true for nearly all Japanese text).
      if (i >= 0 && lower.length === text.length) marks.push([i, i + w.length]);
    });
    marks.sort(function (a, b) { return a[0] - b[0]; });
    var pos = 0;
    marks.forEach(function (m) {
      if (m[0] < pos) return;
      el.appendChild(document.createTextNode(text.slice(pos, m[0])));
      var mk = document.createElement("mark");
      mk.textContent = text.slice(m[0], m[1]);
      el.appendChild(mk);
      pos = m[1];
    });
    el.appendChild(document.createTextNode(text.slice(pos)));
  }

  function render(rows, words) {
    rows.forEach(function (r) {
      var li = document.createElement("li");
      var lv = document.createElement("span");
      lv.className = "level";
      lv.textContent = r[3];
      var a = document.createElement("a");
      // r[6]: 1 = own page, 0 = parent's first page, -n = page n of the parent's page.
      a.href = r[6] === 1 ? SITE_BASE + "/records/" + r[0] + "/"
        : SITE_BASE + "/records/" + r[1] + "/" + (r[6] < 0 ? "page/" + -r[6] + "/" : "") + "#r" + r[0];
      highlight(a, r[2], words);
      li.appendChild(lv);
      li.appendChild(a);
      var extra = [r[7], r[4]].filter(Boolean).join("　");
      if (extra) {
        var d = document.createElement("span");
        d.className = "meta";
        d.textContent = extra;
        li.appendChild(d);
      }
      var path = pathOf(r[1]);
      if (path) {
        var p = document.createElement("div");
        p.className = "meta";
        p.textContent = path;
        li.appendChild(p);
      }
      list.appendChild(li);
    });
  }

  function link(st, text) {
    var a = document.createElement("a");
    a.href = hashOf(st);
    a.textContent = text;
    return a;
  }

  function showPager(st, pages) {
    pager.textContent = "";
    if (pages < 2) return;
    var p = st.p;
    function add(n, text) {
      if (n === p && /^\d+$/.test(text)) {
        var el = document.createElement("span");
        el.setAttribute("aria-current", "page");
        el.textContent = text;
        pager.appendChild(el);
      } else pager.appendChild(link(withState(st, { p: n }), text));
    }
    if (p > 1) { add(1, "« 最初"); add(p - 1, "‹ 前へ"); }
    // A window of page numbers around the current one.
    var from = Math.max(1, p - 3), to = Math.min(pages, p + 3);
    for (var n = from; n <= to; n++) add(n, String(n));
    if (p < pages) { add(p + 1, "次へ ›"); add(pages, "最後 »"); }
  }

  function scrollOnPageChange(p) {
    if (lastPage !== null && lastPage !== p) window.scrollTo(0, 0);
    lastPage = p;
  }

  /** Every record in tree order, one page of PAGE rows. */
  function browse(st, my) {
    var total = meta.records;
    var size = st.n || PAGE;
    var pages = Math.max(1, Math.ceil(total / size));
    var p = Math.min(Math.max(1, st.p), pages);
    var from = (p - 1) * size, to = Math.min(from + size, total);
    var need = [], starts = [], start = 0;
    for (var s = 0; s < meta.shards; s++) {
      var n = meta.counts[s];
      if (start < to && start + n > from) { need.push(s); starts.push(start); }
      start += n;
    }
    status.textContent = "読み込み中…";
    Promise.all(need.map(function (s) { return part("d" + s); })).then(function (shards) {
      if (my !== seq) return;
      var rows = [];
      shards.forEach(function (shard, i) {
        shard.rows.forEach(function (r, j) {
          var k = starts[i] + j;
          if (k >= from && k < to) rows.push(r);
        });
      });
      status.textContent = total === 0 ? "記述がありません。"
        : "全 " + total + " 件" + (pages > 1 ? "（" + (from + 1) + "–" + to + " 件目）" : "") + "。資料群の順に並べています。";
      render(rows, []);
      showPager(withState(st, { p: p }), pages);
      scrollOnPageChange(p);
    }).catch(function () {
      if (my === seq) status.textContent = "索引を読み込めませんでした。";
    });
  }

  // ---- Facets ---------------------------------------------------------------------------

  /** Facet groups: key in the fragment, heading, values of a row, label of a value. */
  function facetGroups(st) {
    var groups = [
      { key: "lv", title: "種別", values: function (r) { return [r[3]]; }, label: String },
    ];
    if (Object.keys(names.repos).length) groups.push({
      key: "rp", title: "リポジトリ",
      values: function (r) { var n = names.repos[rootOf(r)]; return n ? [n] : []; },
      label: String,
    });
    var title = function (v) { return tree[v] ? tree[v][1] : (v === st.in && st.inl) || "記述 " + v; };
    groups.push({ key: "in", title: "資料群", values: function (r) { return [rootOf(r)]; }, label: title });
    // Inside a scope, the parts directly below it; picking one narrows the scope to it.
    if (st.in) groups.push({ key: "in", title: "この中の区分", noChip: true, label: title,
      values: function (r) { var v = partBelow(r, st.in); return v == null ? [] : [v]; } });
    groups.push(
      { key: "ag", title: "名前", values: function (r) { return r[10]; },
        label: function (v) { return names.agents[v] || String(v); } },
      { key: "sb", title: "主題", values: function (r) { return r[11]; },
        label: function (v) { return names.subjects[v] || String(v); } }
    );
    return groups;
  }

  function keep(r, st) {
    if (st.in && !under(r, st.in)) return false;
    if (st.lv && r[3] !== st.lv) return false;
    if (st.rp && names.repos[rootOf(r)] !== st.rp) return false;
    if (st.ag && r[10].indexOf(st.ag) < 0) return false;
    if (st.sb && r[11].indexOf(st.sb) < 0) return false;
    if (st.from || st.to) {
      if (!r[8]) return false; // no year: left out while a range is set
      if (st.from && r[9] < st.from) return false;
      if (st.to && r[8] > st.to) return false;
    }
    return true;
  }

  function showFacets(hits, st, groups) {
    facetsBox.textContent = "";
    groups.forEach(function (g) {
      var counts = new Map();
      hits.forEach(function (h) {
        g.values(h[1]).forEach(function (v) { counts.set(v, (counts.get(v) || 0) + 1); });
      });
      if (!counts.size) return;
      var items = Array.from(counts.entries()).sort(function (a, b) {
        return b[1] - a[1] || collator.compare(g.label(a[0]), g.label(b[0]));
      }).slice(0, FACET_MAX);
      var sec = document.createElement("section");
      sec.className = "facet";
      var h = document.createElement("h2");
      h.textContent = g.title;
      sec.appendChild(h);
      var ul = document.createElement("ul");
      var top = items.reduce(function (m, it) { return Math.max(m, it[1]); }, 1);
      items.forEach(function (it, i) {
        var li = document.createElement("li");
        li.style.setProperty("--share", (it[1] / top).toFixed(3));
        if (i >= FACET_SHOWN) li.hidden = true;
        var change = {};
        change[g.key] = it[0];
        var a = link(withState(st, change), g.label(it[0]));
        a.title = g.label(it[0]); // the name may be cut short with "…"
        if (st[g.key] === it[0]) a.setAttribute("aria-current", "true");
        var n = document.createElement("span");
        n.className = "count";
        n.textContent = it[1];
        li.appendChild(a);
        li.appendChild(n);
        ul.appendChild(li);
      });
      sec.appendChild(ul);
      if (items.length > FACET_SHOWN) {
        var more = document.createElement("button");
        more.type = "button";
        more.className = "facet-more";
        more.textContent = "さらに表示（" + (items.length - FACET_SHOWN) + "）";
        more.addEventListener("click", function () {
          Array.prototype.forEach.call(ul.children, function (li) { li.hidden = false; });
          more.remove();
          ul.children[FACET_SHOWN].querySelector("a").focus();
        });
        sec.appendChild(more);
      }
      facetsBox.appendChild(sec);
    });
  }

  /** The filters in use, each with a link that removes it. */
  function showChips(st, groups) {
    chips.textContent = "";
    var used = [];
    groups.forEach(function (g) {
      if (g.noChip || st[g.key] == null || st[g.key] === "") return;
      // A scope below a top collection reads "範囲：<title> 以下".
      if (g.key === "in" && (tree[st.in] ? tree[st.in][0] != null : !!st.inl)) used.push(["in", "範囲：" + g.label(st.in) + " 以下"]);
      else used.push([g.key, g.title + "：" + g.label(st[g.key])]);
    });
    if (st.from || st.to) used.push(["years", "年：" + (st.from || "") + "–" + (st.to || "")]);
    if (!used.length) return;
    used.forEach(function (u) {
      var change = u[0] === "years" ? { from: null, to: null } : {};
      if (u[0] !== "years") change[u[0]] = null;
      var a = link(withState(st, change), u[1] + " ×");
      a.className = "chip";
      a.setAttribute("aria-label", u[1] + " を外す");
      chips.appendChild(a);
    });
    if (used.length > 1) {
      var all = link(withState(st, { in: null, lv: "", rp: "", ag: null, sb: null, from: null, to: null }), "条件をすべて外す");
      all.className = "chip-clear";
      chips.appendChild(all);
    }
  }

  function sortHits(hits, sort) {
    var dir = /-desc$/.test(sort) ? -1 : 1;
    var key = sort.replace(/-desc$/, "");
    // Records without the value go last in both directions; ties keep tree order (h[2]).
    function nullsLast(get, cmp) {
      return function (a, b) {
        var x = get(a[1]), y = get(b[1]);
        if (!x && !y) return a[2] - b[2];
        if (!x) return 1;
        if (!y) return -1;
        return dir * cmp(x, y) || a[2] - b[2];
      };
    }
    if (key === "title") hits.sort(function (a, b) { return dir * collator.compare(a[1][2], b[1][2]) || a[2] - b[2]; });
    else if (key === "year") hits.sort(nullsLast(function (r) { return r[8]; }, function (x, y) { return x - y; }));
    else if (key === "id") hits.sort(nullsLast(function (r) { return r[7]; }, collator.compare));
    else hits.sort(function (a, b) { return b[0] - a[0] || a[2] - b[2]; });
  }

  function syncControls(st) {
    if (sizeSel) sizeSel.value = String(st.n || PAGE);
    sortSel.value = st.sort;
    if (sortSel.value !== st.sort) sortSel.value = "";
    fromIn.value = st.from || "";
    toIn.value = st.to || "";
  }

  function inRange(st, a, b) { return (!st.from || b >= st.from) && (!st.to || a <= st.to); }

  /** Year files covering the range, with their sizes: [[name, bytes], ...]. meta.decades maps a
   *  decade to the bytes of its file, or to {year: bytes} when it is cut into year files. */
  function yearFiles(st) {
    var out = [];
    Object.keys(meta.decades || {}).forEach(function (d) {
      var v = meta.decades[d], n = Number(d);
      if (!inRange(st, n, n + 9)) return;
      if (typeof v === "number") { out.push(["y" + d + "s", v]); return; }
      Object.keys(v).forEach(function (y) { if (inRange(st, Number(y), Number(y))) out.push(["y" + y, v[y]]); });
    });
    return out;
  }

  /** Files to read: the word's shards (every shard without a word), or the decade files of the
   *  year range when they are smaller. */
  function sources(st, query) {
    var shardsP = query.any.length ? candidateShards(query)
      : Promise.resolve(Array.from({ length: meta.shards }, function (_, i) { return i; }));
    return shardsP.then(function (shards) {
      var files = shards.map(function (s) { return "d" + s; });
      if (!st.from && !st.to) return files;
      var years = yearFiles(st);
      var sum = function (n, b) { return n + b; };
      var yearBytes = years.map(function (f) { return f[1]; }).reduce(sum, 0);
      var shardBytes = shards.map(function (s) { return meta.shardBytes[s]; }).reduce(sum, 0);
      return yearBytes < shardBytes ? years.map(function (f) { return f[0]; }) : files;
    });
  }

  /** Normalised text of a row, by field ("" = everything). The breadcrumb path is shown but not
   *  matched: otherwise every record under a matching collection would be a hit. */
  var flat = function (s) { return norm(s).replace(/\s+/g, " "); };
  var flatNames = { agents: {}, subjects: {} }; // one name is linked to many records
  function linked(kind, ids) {
    return ids.map(function (id) {
      if (flatNames[kind][id] == null) flatNames[kind][id] = flat(names[kind][id] || "");
      return flatNames[kind][id];
    }).join("\n");
  }
  function fieldsOf(r) {
    var f = { title: flat(r[2]), notes: flat(r[5]), name: linked("agents", r[10]), subject: linked("subjects", r[11]), id: flat(r[7]) };
    f[""] = [f.title, flat(r[4]), f.notes, f.name, f.subject, f.id].join("\n");
    return f;
  }

  /** Words and/or filters: match, narrow, count facets, sort and show one page. */
  function search(st, query, my) {
    status.textContent = "検索中…";
    // Words that can stand in a title: marked there, and they raise a hit in the default order.
    var words = [].concat.apply([], query.any)
      .filter(function (t) { return !t.field || t.field === "title"; })
      .map(function (t) { return t.text; });
    sources(st, query).then(function (files) {
      return Promise.all(files.map(part)).then(function (parts) { return [files, parts]; });
    }).then(function (res) {
      if (my !== seq) return;
      var hits = [], seen = {};
      res[1].forEach(function (p, i) {
        var f = res[0][i];
        var first = f.charAt(0) === "d" ? starts[Number(f.slice(1))] : 0;
        p.rows.forEach(function (r, j) {
          // A record spanning several years is in each of their files: count it once.
          if (seen[r[0]]) return;
          seen[r[0]] = true;
          var order = p.pos ? p.pos[j] : first + j; // tree order, for ties and the default order
          var text = fieldsOf(r);
          if (!matches(query, text)) return;
          if (!keep(r, st)) return;
          var score = words.filter(function (w) { return text.title.indexOf(w) >= 0; }).length;
          hits.push([score, r, order]);
        });
      });
      var groups = facetGroups(st);
      sortHits(hits, st.sort);
      var total = hits.length;
      var size = st.n || PAGE;
      var pages = Math.max(1, Math.ceil(total / size));
      var p = Math.min(Math.max(1, st.p), pages);
      var from = (p - 1) * size, to = Math.min(from + size, total);
      status.textContent = total + " 件" + (pages > 1 ? "（" + (from + 1) + "–" + to + " 件目）" : "") + "。"
        + (!query.any.length && !st.sort ? "資料群の順に並べています。" : "");
      showChips(st, groups);
      showFacets(hits, st, groups);
      side.hidden = false;
      render(hits.slice(from, to).map(function (h) { return h[1]; }), words);
      showPager(withState(st, { p: p }), pages);
      scrollOnPageChange(p);
    }).catch(function () {
      if (my === seq) status.textContent = "索引を読み込めませんでした。";
    });
  }

  // ---- Rows of conditions (詳しい条件) ----------------------------------------------------
  // The rows are another way to write the query: the form turns them into the text of the search box,
  // and a query typed there (or opened from a link) is shown as rows.

  function addRow(row) {
    var el = advRow.content.firstElementChild.cloneNode(true);
    el.querySelector("[data-op]").value = row.op;
    el.querySelector("[data-field]").value = row.field;
    el.querySelector("[data-text]").value = rowText(row);
    el.querySelector("[data-remove]").addEventListener("click", function () {
      var next = el.nextElementSibling || el.previousElementSibling;
      el.remove();
      if (!next) next = addRow({ op: "and", field: "", text: "" });
      numberRows();
      next.querySelector("[data-text]").focus();
    });
    advRows.appendChild(el);
    numberRows();
    return el;
  }
  function numberRows() {
    Array.prototype.forEach.call(advRows.children, function (el, i) {
      el.setAttribute("aria-label", "条件 " + (i + 1));
      // Nothing comes before the first row, so it cannot be "or".
      var op = el.querySelector("[data-op]");
      op.querySelector("[value=or]").disabled = i === 0;
      if (i === 0 && op.value === "or") op.value = "and";
    });
  }
  var shownQuery = null; // query the rows were made from; paging or a facet leaves the rows alone
  function syncRows(q, rows) {
    if (q === shownQuery) return;
    shownQuery = q;
    var had = advRows.contains(document.activeElement);
    advRows.textContent = "";
    rows.forEach(addRow);
    if (!rows.length) addRow({ op: "and", field: "", text: "" });
    if (had) advRows.lastElementChild.querySelector("[data-text]").focus();
  }

  function run() {
    var my = ++seq;
    var st = readState();
    var rows = parseQuery(st.q);
    input.value = st.q;
    syncControls(st);
    syncRows(st.q, rows);
    // A page, facet or chip link is about to go away: keep the keyboard at the new result count.
    var on = document.activeElement;
    if (pager.contains(on) || chips.contains(on) || facetsBox.contains(on)) status.focus({ preventScroll: true });
    list.textContent = "";
    pager.textContent = "";
    chips.textContent = "";
    facetsBox.textContent = "";
    side.hidden = true;
    // Wait for meta.json: it carries the kanji table that norm() needs.
    if (!meta) { status.textContent = "読み込み中…"; return; }
    var query = compile(rows, norm);
    document.title = (st.q ? st.q + " | " : "") + pageTitle;
    var empty = !query.any.length && !query.not.length;
    if (empty && !filtered(st) && !st.sort) { browse(st, my); return; }
    if (!query.any.length && !st.from && !st.to && meta.shards > ALL_SHARDS) {
      // Filtering every record would download the whole index (megabytes on a large site).
      // Years are the exception: the decade files hold only the records of the range.
      status.textContent = query.not.length
        ? "「除く」語だけでは検索できません。探す語か、年の範囲を入れてください。"
        : st.in && empty ? "この範囲の中を探す語か、年の範囲を入れてください。"
        : "絞り込みや並び替えをするには、探す語を入れてください。";
      if (st.in && empty) {
        // Opened from a record page's "詳しい条件": show the rows and keep the scope removable.
        adv.open = true;
        var scope = link(withState(st, { in: null }), "範囲：" + (st.inl || "記述 " + st.in) + " 以下 ×");
        scope.className = "chip";
        scope.setAttribute("aria-label", scope.textContent.replace(/ ×$/, "") + " を外す");
        chips.appendChild(scope);
      }
      chips.appendChild(link(withState(st, { q: "", in: null, lv: "", rp: "", ag: null, sb: null, from: null, to: null, sort: "" }), "すべての資料を資料群の順に見る"));
      return;
    }
    search(st, query, my);
  }

  function submitQuery(q) {
    // A new query keeps the collection scope, the years and the sort; facets are dropped.
    var st = readState();
    location.hash = hashOf(withState(st, { q: q, lv: "", rp: "", ag: null, sb: null }));
  }
  form.addEventListener("submit", function (e) { e.preventDefault(); submitQuery(input.value.trim()); });
  advForm.addEventListener("submit", function (e) {
    e.preventDefault();
    submitQuery(writeQuery(Array.prototype.map.call(advRows.children, function (el) {
      return {
        op: el.querySelector("[data-op]").value,
        field: el.querySelector("[data-field]").value,
        text: el.querySelector("[data-text]").value,
      };
    })));
  });
  document.getElementById("search-advanced-add").addEventListener("click", function () {
    addRow({ op: "and", field: "", text: "" }).querySelector("[data-text]").focus();
  });
  adv.hidden = false; // hidden in the page: the rows need this script
  function applyRefine() {
    var n = sizeSel ? Number(sizeSel.value) : PAGE;
    location.hash = hashOf(withState(readState(), { sort: sortSel.value, n: n === PAGE ? null : n, from: year(fromIn.value), to: year(toIn.value) }));
  }
  refine.addEventListener("submit", function (e) { e.preventDefault(); applyRefine(); });
  sortSel.addEventListener("change", applyRefine);
  if (sizeSel) sizeSel.addEventListener("change", applyRefine);
  window.addEventListener("hashchange", run);
  load("meta")
    .then(function (data) {
      meta = data;
      setFold(data.fold);
      for (var s = 0, n = 0; s < data.shards; s++) { starts.push(n); n += data.counts[s]; }
      run();
    })
    .catch(function () { status.textContent = "索引を読み込めませんでした。"; });
  run();
})();
