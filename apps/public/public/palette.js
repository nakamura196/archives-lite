// Quick search palette (⌘K / Ctrl+K / "/"), recently viewed records, and ← → between siblings.
// Everything here is an extra: without script the header search form, the links and the pages work as before.
// Titles come from /search-index/palette.json (fetched on first open); people and subjects from the
// names.json files of their indexes. Recently viewed records stay in this browser (localStorage) only.
(function () {
  "use strict";
  var RECENT_KEY = "al-recent" + (document.documentElement.dataset.base || ""); // per sub-path: sites on one origin must not share it
  var RECENT_MAX = 8;
  var LIMIT = 8;
  var data = null; // promise of { rows, levels, roots: id -> title, agents, subjects }
  var dlg, input, list, items = [], active = 0;

  // ---- recently viewed ----
  function readRecent() {
    try { return JSON.parse(localStorage.getItem(RECENT_KEY) || "[]"); } catch (e) { return []; }
  }
  var here = document.body.dataset.rec;
  if (here) {
    try {
      var cur = JSON.parse(here);
      cur.href = location.pathname;
      var rec = readRecent().filter(function (x) { return x.id !== cur.id; });
      rec.unshift(cur);
      localStorage.setItem(RECENT_KEY, JSON.stringify(rec.slice(0, RECENT_MAX)));
    } catch (e) { /* storage may be off */ }
  }
  var recentBox = document.getElementById("recent");
  if (recentBox) {
    var r = readRecent();
    if (r.length) {
      var ul = recentBox.querySelector("ul");
      r.forEach(function (x) {
        var li = document.createElement("li");
        var a = document.createElement("a");
        a.href = x.href;
        var lv = document.createElement("span");
        lv.className = "recent-level";
        lv.textContent = x.level || "";
        var t = document.createElement("span");
        t.className = "recent-title";
        t.textContent = x.title;
        a.appendChild(lv);
        a.appendChild(t);
        li.appendChild(a);
        ul.appendChild(li);
      });
      recentBox.hidden = false;
    }
  }

  // ---- ← → between siblings ----
  document.addEventListener("keydown", function (e) {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || isTyping(e.target)) return;
    if (/^(AUDIO|VIDEO|OBJECT|EMBED|IFRAME)$/.test(e.target.tagName)) return; // the player uses the arrows itself
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      var a = document.querySelector(e.key === "ArrowLeft" ? "a[data-key=prev]" : "a[data-key=next]");
      if (a) { e.preventDefault(); location.href = a.href; }
    }
  });

  // ---- palette ----
  function isTyping(t) {
    return t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
  }
  function norm(s) { return (s || "").normalize("NFKC").toLowerCase(); }

  var SITE_BASE = document.documentElement.dataset.base || ""; // sub-path of the site ("" at the root), set by Base.astro
  function load() {
    if (data) return data;
    var j = function (u) { return fetch(u).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); };
    data = Promise.all([j(SITE_BASE + "/search-index/palette.json"), j(SITE_BASE + "/agents/names.json"), j(SITE_BASE + "/subjects/names.json")]).then(function (v) {
      var p = v[0] || { rows: [], levels: [] };
      var roots = {};
      p.rows.forEach(function (row) { if (row[4] === row[0]) roots[row[0]] = row[1]; row.n = norm(row[1]); });
      var names = function (rows, path) {
        return (rows || []).map(function (x) { return { id: x[0], t: x[1], n: norm(x[1]), meta: x[2], href: SITE_BASE + path + x[0] + "/" }; });
      };
      return { rows: p.rows, levels: p.levels, roots: roots, agents: names(v[1], "/agents/"), subjects: names(v[2], "/subjects/") };
    });
    return data;
  }

  function build() {
    dlg = document.createElement("dialog");
    dlg.className = "palette";
    dlg.setAttribute("aria-label", "すばやく探す");
    dlg.innerHTML =
      '<div class="palette-box">' +
      '<div class="palette-head"><span class="palette-icon" aria-hidden="true"></span>' +
      '<input type="search" class="palette-input" placeholder="題名・人物・件名を入力…" autocomplete="off" spellcheck="false" aria-label="すばやく探す" role="combobox" aria-autocomplete="list" aria-expanded="true" aria-controls="palette-list" />' +
      '<button type="button" class="palette-close" title="Esc">閉じる</button></div>' +
      '<ul class="palette-list" id="palette-list" role="listbox" aria-label="候補"></ul><p class="sr-only" role="status"></p>' +
      '<div class="palette-foot"><span><kbd>↑</kbd><kbd>↓</kbd> 選ぶ</span><span><kbd>Enter</kbd> 開く</span><span><kbd>⌘</kbd><kbd>K</kbd> いつでも</span></div>' +
      "</div>";
    document.body.appendChild(dlg);
    input = dlg.querySelector(".palette-input");
    list = dlg.querySelector(".palette-list");
    dlg.addEventListener("click", function (e) { if (e.target === dlg) dlg.close(); });
    dlg.querySelector(".palette-close").addEventListener("click", function () { dlg.close(); });
    input.addEventListener("input", render);
    input.addEventListener("keydown", function (e) {
      // Enter / arrows while a Japanese/Chinese/Korean IME is composing belong to the IME
      // (confirming a conversion), not to the palette. Safari reports keyCode 229 instead.
      if (isComposing(e)) return;
      if (e.key === "ArrowDown") { e.preventDefault(); move(1); }
      else if (e.key === "ArrowUp") { e.preventDefault(); move(-1); }
      else if (e.key === "Enter") {
        e.preventDefault();
        var it = items[active];
        if (it) location.href = it.href;
        else if (input.value.trim()) location.href = fullSearch(input.value);
      }
    });
  }

  function isComposing(e) { return e.isComposing || e.keyCode === 229; }
  function fullSearch(q) { return SITE_BASE + "/search/#q=" + encodeURIComponent(q.trim()); }

  function open(q) {
    if (!dlg) build();
    if (!dlg.open) dlg.showModal();
    input.value = q || "";
    input.focus();
    render();
    load().then(render);
  }

  function move(d) {
    if (!items.length) return;
    active = (active + d + items.length) % items.length;
    paintActive();
  }
  function paintActive() {
    var lis = list.querySelectorAll("[role=option]");
    if (!lis.length) input.removeAttribute("aria-activedescendant");
    lis.forEach(function (li, i) {
      li.setAttribute("aria-selected", i === active ? "true" : "false");
      if (i === active) {
        li.scrollIntoView({ block: "nearest" });
        input.setAttribute("aria-activedescendant", li.id); // focus stays in the box
      }
    });
  }

  function mark(el, text, words) {
    // Wraps the first match of each word in <mark>, without innerHTML.
    var n = norm(text), spans = [];
    words.forEach(function (w) { var i = n.indexOf(w); if (i >= 0) spans.push([i, i + w.length]); });
    spans.sort(function (a, b) { return a[0] - b[0]; });
    var pos = 0;
    spans.forEach(function (s) {
      if (s[0] < pos) return;
      el.appendChild(document.createTextNode(text.slice(pos, s[0])));
      var m = document.createElement("mark");
      m.textContent = text.slice(s[0], s[1]);
      el.appendChild(m);
      pos = s[1];
    });
    el.appendChild(document.createTextNode(text.slice(pos)));
  }

  function score(n, words) {
    var s = 0;
    for (var i = 0; i < words.length; i++) {
      var at = n.indexOf(words[i]);
      if (at < 0) return -1;
      s += at === 0 ? 30 : 10;
    }
    return s - n.length / 20;
  }

  function pick(arr, words, limit, extra) {
    var out = [];
    for (var i = 0; i < arr.length; i++) {
      var s = score(arr[i].n, words);
      if (s >= 0) out.push([s + (extra ? extra(arr[i]) : 0), arr[i]]);
    }
    out.sort(function (a, b) { return b[0] - a[0]; });
    return out.slice(0, limit).map(function (x) { return x[1]; });
  }

  function render() {
    var q = input.value.trim();
    var words = norm(q).split(/\s+/).filter(Boolean);
    list.textContent = "";
    items = [];
    active = 0;
    var groups = [];
    if (!words.length) {
      var rec = readRecent();
      if (rec.length) groups.push(["最近見た記述", rec.map(function (x) { return { title: x.title, href: x.href, meta: x.level }; })]);
      groups.push(["移動", [
        { title: "資料群の一覧", href: SITE_BASE + "/collections/", meta: "" },
        { title: "人物・団体", href: SITE_BASE + "/agents/", meta: "" },
        { title: "件名", href: SITE_BASE + "/subjects/", meta: "" },
        { title: "詳しく検索する", href: SITE_BASE + "/search/", meta: "" },
      ]]);
    }
    var d = resolved;
    if (words.length && d) {
      var recs = pick(d.rows, words, LIMIT, function (r) { return r[4] === r[0] ? 15 : 0; })
        .map(function (r) {
          var under = r[4] !== r[0] && d.roots[r[4]] ? d.roots[r[4]] : "";
          return { title: r[1], href: SITE_BASE + (r[5] || "/records/" + r[0] + "/"), meta: [d.levels[r[2]], r[3] || "", under].filter(Boolean).join(" ・ ") };
        });
      if (recs.length) groups.push(["記述", recs]);
      var ag = pick(d.agents, words, 4).map(function (x) { return { title: x.t, href: x.href, meta: x.meta }; });
      if (ag.length) groups.push(["人物・団体", ag]);
      var sb = pick(d.subjects, words, 4).map(function (x) { return { title: x.t, href: x.href, meta: x.meta }; });
      if (sb.length) groups.push(["件名", sb]);
    }
    if (words.length) groups.push(["", [{ title: "「" + q + "」を本文まで検索", href: fullSearch(q), meta: "→", full: true }]]);
    if (words.length && !d) {
      var wait = document.createElement("li");
      wait.className = "palette-wait";
      wait.setAttribute("role", "presentation");
      wait.textContent = "題名の一覧を読み込んでいます…";
      list.appendChild(wait);
    }
    groups.forEach(function (g) {
      // A listbox may hold only options and groups of options.
      var box = list;
      if (g[0]) {
        var group = document.createElement("li");
        group.setAttribute("role", "group");
        group.setAttribute("aria-label", g[0]);
        var h = document.createElement("div");
        h.className = "palette-group";
        h.setAttribute("aria-hidden", "true"); // the group's name says it
        h.textContent = g[0];
        box = document.createElement("ul");
        box.setAttribute("role", "presentation");
        group.appendChild(h);
        group.appendChild(box);
        list.appendChild(group);
      }
      g[1].forEach(function (it) {
        var li = document.createElement("li");
        li.setAttribute("role", "option");
        if (it.full) li.className = "palette-full";
        var a = document.createElement("a");
        a.href = it.href;
        a.tabIndex = -1; // chosen with the arrow keys
        var t = document.createElement("span");
        t.className = "palette-title";
        mark(t, it.title, words);
        var m = document.createElement("span");
        m.className = "palette-meta";
        m.textContent = it.meta || "";
        a.appendChild(t);
        a.appendChild(m);
        li.appendChild(a);
        var idx = items.length;
        li.id = "palette-option-" + idx;
        li.addEventListener("mousemove", function () { if (active !== idx) { active = idx; paintActive(); } });
        box.appendChild(li);
        items.push(it);
      });
    });
    paintActive();
    dlg.querySelector("[role=status]").textContent = !words.length ? "" : d ? "候補 " + items.length + " 件" : "題名の一覧を読み込んでいます…";
  }
  var resolved = null;
  var origLoad = load;
  load = function () { return origLoad().then(function (d) { resolved = d; return d; }); };

  document.addEventListener("keydown", function (e) {
    var k = e.key && e.key.toLowerCase();
    if ((e.metaKey || e.ctrlKey) && k === "k") { e.preventDefault(); open(""); }
    // No single-letter shortcut such as "/": it would also fire on speech input (WCAG 2.1.4).
  });
  // The header's search box and the hero's open the palette instead of a plain field.
  document.querySelectorAll("[data-palette]").forEach(function (el) {
    el.addEventListener("click", function (e) { e.preventDefault(); open(el.value || ""); });
    el.addEventListener("keydown", function (e) {
      if (isComposing(e)) return;
      if (e.key.length === 1 && !e.metaKey && !e.ctrlKey) { e.preventDefault(); open(e.key); }
    });
    // With an IME on, the first key starts a composition in this field instead of opening
    // the palette; open it with the confirmed text once the composition ends.
    el.addEventListener("compositionend", function () { setTimeout(function () { open(el.value || ""); }, 0); });
    el.addEventListener("pointerenter", load, { once: true });
  });
  document.documentElement.classList.add("has-palette");
})();
