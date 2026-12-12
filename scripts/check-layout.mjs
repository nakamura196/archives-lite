#!/usr/bin/env node
// Layout and design check of a built public site (apps/public), in the system Chrome.
//
// Usage:
//   node scripts/check-layout.mjs --dist DIR [--base /archives-lite/] [--out DIR]
//        [--widths 375,768,1280,1920,3000] [--allow FILE] [--inject-css FILE] [--only home,leaf]
//
// It serves DIR itself on a free port (under --base), opens a representative page of every page type
// at each width, and checks, on the rendered page:
//   overflow    the page scrolls sideways (document wider than the window)
//   squeezed    a text squeezed into a column under ~3 characters wide, wrapping one or two characters
//               per line (the collection tree bug of 2026-12-10)
//   strip       on very wide windows (> 1920px) the content sits in a narrow strip far from the centre
//               (the full-width about page of 2026-12-10)
//   colour      a coloured block (band, panel, button, bar) whose hue is far from the accent colour
//               (the blue title band beside red buttons of 2026-12-10)
//   contrast    text below WCAG AA contrast against its background (4.5:1, 3:1 for large text)
//   overlap     links, buttons or inputs of the header overlapping each other
//   image       an image that did not load (naturalWidth 0)
//   console     console errors, page errors and failed same-origin requests
// Writes a screenshot per page and width, OUT/index.html (contact sheet), OUT/report.json and exits 1
// when anything is found that the allowlist (default scripts/layout-allowlist.json) does not accept.
// See docs/notes/layout-checks.md for the thresholds and why.

import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { chromium } from "playwright-core";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const { values: opt } = parseArgs({
  options: {
    dist: { type: "string" },
    base: { type: "string", default: "/" },
    out: { type: "string", default: "layout-report" },
    widths: { type: "string", default: "375,768,1280,1920,3000" },
    height: { type: "string", default: "900" },
    allow: { type: "string", default: join(root, "scripts", "layout-allowlist.json") },
    "inject-css": { type: "string" },
    only: { type: "string" },
    concurrency: { type: "string", default: "4" },
    "max-shot-height": { type: "string", default: "8000" },
  },
});
if (!opt.dist) {
  console.error("usage: node scripts/check-layout.mjs --dist DIR [--base /path/] [--out DIR]");
  process.exit(2);
}
const dist = resolve(opt.dist);
const outDir = resolve(opt.out);
const base = ("/" + opt.base.replace(/^\/+|\/+$/g, "") + "/").replace(/^\/\/$/, "/");
const widths = opt.widths.split(",").map(Number);
const height = Number(opt.height);
const injectCss = opt["inject-css"] ? readFileSync(opt["inject-css"], "utf8") : null;
const allow = existsSync(opt.allow) ? JSON.parse(readFileSync(opt.allow, "utf8")) : [];
mkdirSync(join(outDir, "shots"), { recursive: true });

// ---------- static server ----------
const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css",
  ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp", ".xml": "application/xml",
  ".txt": "text/plain; charset=utf-8", ".ttl": "text/turtle", ".csv": "text/csv; charset=utf-8",
  ".pdf": "application/pdf", ".woff2": "font/woff2", ".ico": "image/x-icon", ".mp4": "video/mp4", ".mp3": "audio/mpeg",
};
const server = createServer((req, res) => {
  const url = new URL(req.url, "http://x");
  let p = decodeURIComponent(url.pathname);
  if (!p.startsWith(base)) return send404(res);
  p = p.slice(base.length);
  let file = join(dist, p);
  if (!file.startsWith(dist)) return send404(res);
  if (existsSync(file) && statSync(file).isDirectory()) {
    if (!url.pathname.endsWith("/")) {
      res.writeHead(301, { location: url.pathname + "/" + url.search });
      return res.end();
    }
    file = join(file, "index.html");
  }
  if (!existsSync(file)) return send404(res);
  res.writeHead(200, { "content-type": TYPES[extname(file).toLowerCase()] ?? "application/octet-stream" });
  res.end(readFileSync(file));
});
function send404(res) {
  const f = join(dist, "404.html");
  res.writeHead(404, { "content-type": "text/html; charset=utf-8" });
  res.end(existsSync(f) ? readFileSync(f) : "not found");
}
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const origin = `http://127.0.0.1:${server.address().port}`;
const site = origin + base.replace(/\/$/, "");

// ---------- page discovery (from the files, no hard-coded ids) ----------
const ls = (d) => (existsSync(join(dist, d)) ? readdirSync(join(dist, d)) : []);
const has = (p) => existsSync(join(dist, p, "index.html"));
const numericDirs = (d) => ls(d).filter((n) => /^\d+$/.test(n) && has(`${d}/${n}`));
const biggest = (d) =>
  numericDirs(d).sort((a, b) => statSync(join(dist, d, b, "index.html")).size - statSync(join(dist, d, a, "index.html")).size)[0];
const treeOf = (id) => {
  const f = join(dist, "tree", `${id}.json`);
  return existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : [];
};

function discover() {
  const pages = [];
  const add = (name, path) => path && pages.push({ name, path });
  add("home", "/");
  if (has("collections")) add("collections", "/collections/");
  // Collections are the numeric folders under collections/ (each holds finding-aid/).
  const roots = ls("collections").filter((n) => /^\d+$/.test(n));
  // Walk the trees (tree/<id>.json: [id, title, level, date, kids, files]) for the deepest node with
  // children, and the longest-titled leaf under it.
  let deepest = null, root = null;
  for (const r of roots) {
    const stack = [[Number(r), 0, null]];
    while (stack.length) {
      const [id, depth] = stack.pop();
      const kids = treeOf(id);
      if (kids.length && (!deepest || depth > deepest.depth)) deepest = { id, depth, kids };
      for (const k of kids) if (k[4] > 0) stack.push([k[0], depth + 1]);
    }
    if (!root || treeOf(r).length > treeOf(root).length) root = r;
  }
  if (root) {
    add("fonds", has(`records/${root}`) ? `/records/${root}/` : null);
    if (deepest && deepest.depth > 0) add("series-deep", `/records/${deepest.id}/`);
    if (deepest) {
      const leaves = deepest.kids.filter((k) => k[4] === 0);
      const leaf = leaves.sort((a, b) => String(b[1]).length - String(a[1]).length)[0];
      if (leaf) add("leaf", has(`records/${leaf[0]}`) ? `/records/${leaf[0]}/` : `/records/${deepest.id}/#r${leaf[0]}`);
    }
    if (has(`collections/${root}/finding-aid`)) add("finding-aid", `/collections/${root}/finding-aid/`);
    const dig = numericDirs("digital")[0];
    if (dig) add("digital", `/digital/${dig}/`);
  }
  if (has("agents")) add("agents", "/agents/");
  if (has("agents/by-count")) add("agents-by-count", "/agents/by-count/");
  add("agent", biggest("agents") ? `/agents/${biggest("agents")}/` : null);
  if (has("subjects")) add("subjects", "/subjects/");
  if (has("subjects/cloud")) add("subjects-cloud", "/subjects/cloud/");
  add("subject", biggest("subjects") ? `/subjects/${biggest("subjects")}/` : null);
  if (has("search")) {
    // A query that has hits: the first two characters of the fonds title.
    let q = "文書";
    const t = root && treeOf(root)[0];
    if (t && t[1]) q = String(t[1]).replace(/\s/g, "").slice(0, 2);
    add("search", `/search/?q=${encodeURIComponent(q)}`);
  }
  for (const p of ["timeline", "map", "data", "about", "news", "repository"]) if (has(p)) add(p, `/${p}/`);
  add("404", "/this-page-does-not-exist/");
  const only = opt.only?.split(",");
  return only ? pages.filter((p) => only.includes(p.name)) : pages;
}

// ---------- checks, run inside the page ----------
// Returns { accent, findings: [{check, msg, sel}] } for the current viewport.
function inPageChecks() {
  const vw = document.documentElement.clientWidth;
  const findings = [];
  const add = (check, el, msg) => findings.push({ check, sel: el ? selOf(el) : "", msg });
  function selOf(el) {
    const parts = [];
    for (let e = el; e && e.nodeType === 1 && parts.length < 4; e = e.parentElement) {
      let s = e.tagName.toLowerCase();
      if (e.id) { parts.unshift(s + "#" + e.id); break; }
      const cls = [...e.classList].filter((c) => !c.startsWith("astro-")).slice(0, 2);
      if (cls.length) s += "." + cls.join(".");
      parts.unshift(s);
    }
    return parts.join(" > ");
  }
  const visible = (el) => {
    const cs = getComputedStyle(el);
    if (cs.visibility === "hidden" || cs.display === "none") return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const ignored = (el) => el.closest(".leaflet-container, .skip-link, [aria-hidden='true'], .sr-only, .visually-hidden, svg, iframe, video, audio, script, style, noscript, template");
  const textOf = (el) => [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("").replace(/\s+/g, " ").trim();

  // Colour helpers: any CSS colour (rgb, color(srgb ...), color-mix ...) through a 1x1 canvas.
  const cv = document.createElement("canvas"); cv.width = cv.height = 1;
  const cx = cv.getContext("2d", { willReadFrequently: true });
  const rgba = (c) => {
    const m = /^rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)$/.exec(c);
    if (m) return [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]];
    const f = /^color\(srgb ([\d.e-]+) ([\d.e-]+) ([\d.e-]+)(?: \/ ([\d.]+))?\)$/.exec(c);
    if (f) return [f[1] * 255, f[2] * 255, f[3] * 255, f[4] === undefined ? 1 : +f[4]];
    cx.clearRect(0, 0, 1, 1); cx.fillStyle = "#000"; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1);
    const d = cx.getImageData(0, 0, 1, 1).data;
    return [d[0], d[1], d[2], d[3] / 255];
  };
  const hue = ([r, g, b]) => {
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    if (!d) return 0;
    let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return (h * 60 + 360) % 360;
  };
  const chroma = ([r, g, b]) => Math.max(r, g, b) - Math.min(r, g, b);
  // HSL saturation: slate greys such as #6f7d8a (chroma 27, saturation 11%) count as neutral.
  const sat = (c) => { const mx = Math.max(...c.slice(0, 3)), mn = Math.min(...c.slice(0, 3)); return mx === mn ? 0 : (mx - mn) / (255 - Math.abs(mx + mn - 255)); };
  const hueDist = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };
  const lum = ([r, g, b]) => {
    const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const over = (top, under) => { const a = top[3]; return [0, 1, 2].map((i) => top[i] * a + under[i] * (1 - a)).concat(1); };
  const gradientColours = (img) => (img.match(/(rgba?\([^)]*\)|color\([^)]*\))/g) || []).map(rgba);
  const hex = (c) => "#" + c.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");

  // Accent: what buttons are filled with (the theme's --c-accent-fill / --ds-primary).
  const probe = document.createElement("div");
  const aspace = document.documentElement.dataset.theme === "aspace";
  probe.style.background = aspace ? "var(--c-accent-fill, var(--ds-primary))" : "var(--ds-primary)";
  document.body.append(probe);
  const accent = rgba(getComputedStyle(probe).backgroundColor);
  probe.remove();
  const accentHue = hue(accent);

  // a. horizontal overflow
  const sw = document.documentElement.scrollWidth;
  if (sw > vw + 1) {
    const culprits = [...document.body.querySelectorAll("*")]
      .filter((e) => !ignored(e) && visible(e) && e.getBoundingClientRect().right > vw + 1)
      .filter((e) => !e.parentElement || e.parentElement.getBoundingClientRect().right <= vw + 1)
      .slice(0, 3).map(selOf);
    add("overflow", null, `page is ${sw}px wide in a ${vw}px window; sticking out: ${culprits.join(" | ") || "?"}`);
  }

  const all = [...document.body.querySelectorAll("*")].filter((e) => !ignored(e) && visible(e));

  // b. squeezed text: >6 characters wrapped into a box under ~3 characters wide, 3+ lines.
  for (const el of all) {
    const t = textOf(el);
    if ([...t].length <= 6) continue;
    const fs = parseFloat(getComputedStyle(el).fontSize) || 16;
    for (const n of el.childNodes) {
      if (n.nodeType !== 3 || [...n.textContent.trim()].length <= 6) continue;
      const rg = document.createRange(); rg.selectNodeContents(n);
      const rects = [...rg.getClientRects()].filter((r) => r.width > 0);
      const lines = new Set(rects.map((r) => Math.round(r.top))).size;
      const box = rg.getBoundingClientRect();
      if (lines >= 3 && box.width < 3 * fs && [...n.textContent.trim()].length / lines <= 3) {
        add("squeezed", el, `"${n.textContent.trim().slice(0, 30)}" is ${Math.round(box.width)}px wide over ${lines} lines`);
        break;
      }
    }
  }

  // c. content stuck in a strip on very wide windows (> 1920px): <main>'s content box spans > 80% of
  // the window (no cap), while its text covers < 40% of the window and its centre is more than 20% of the
  // window away from the window's centre. A capped, centred column passes even when a page's text is
  // short; up to 1920px, left-aligned short content is ordinary and not flagged.
  const main = document.querySelector("main") || document.body;
  // Content box: padding that centres the column (aspace's --c-side) is not part of it.
  const mcs = getComputedStyle(main);
  const mainContent = main.getBoundingClientRect().width - parseFloat(mcs.paddingLeft) - parseFloat(mcs.paddingRight);
  if (vw > 1920 && mainContent > 0.8 * vw) {
    let l = Infinity, r = -Infinity;
    const w = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      if (!n.textContent.trim() || !n.parentElement || ignored(n.parentElement) || !visible(n.parentElement)) continue;
      const rg = document.createRange(); rg.selectNodeContents(n);
      const b = rg.getBoundingClientRect();
      if (b.width) { l = Math.min(l, b.left); r = Math.max(r, b.right); }
    }
    if (r > l) {
      const width = r - l, off = Math.abs((l + r) / 2 - vw / 2);
      if (width < 0.4 * vw && off > 0.2 * vw)
        add("strip", main, `content spans ${Math.round(l)}–${Math.round(r)}px (${Math.round((100 * width) / vw)}% of ${vw}px), centre ${Math.round((100 * off) / vw)}% off the window's centre`);
    }
  }

  // d. colour. One accent family plus neutrals (user decision 2026-12-10: no decorative gradients,
  // no second hue such as violet). Flags
  //   gradient  a gradient background on a block (>= 600 px²) or gradient-clipped text;
  //   colour    a fill, border (>= 600 px² blocks and buttons) or text colour with chroma >= 20/255
  //             (text: >= 40) and HSL saturation >= 25% whose hue is > 40° from the accent. Greys, whites and pale tints of the
  //             accent pass; semantic highlights (<mark>) and pictures are skipped.
  const seen = new Set();
  const offHue = (el, what, c) => {
    if (c[3] <= 0.3 || accent[3] === 0) return;
    if (chroma(c) < (what === "text" ? 40 : 20) || sat(c) < 0.25) return;
    const d = hueDist(hue(c), accentHue);
    if (d <= 40) return;
    const key = what + (el.className || el.tagName) + hex(c);
    if (seen.has(key)) return;
    seen.add(key);
    add("colour", el, `${what} ${hex(c)} (hue ${Math.round(hue(c))}°) is ${Math.round(d)}° from accent ${hex(accent)} (hue ${Math.round(accentHue)}°)`);
  };
  for (const el of all) {
    if (el.closest("mark, img, picture, .media, .cc-cover")) continue;
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const big = r.width * r.height >= 600 || el.matches("button, .ds-btn, [type=submit]");
    const clipText = cs.webkitBackgroundClip === "text" || cs.backgroundClip === "text";
    if (/gradient\(/.test(cs.backgroundImage) && (big || clipText)) {
      const key = "gradient" + (el.className || el.tagName);
      if (!seen.has(key)) {
        seen.add(key);
        add("gradient", el, `${clipText ? "gradient text" : "gradient background"}: ${cs.backgroundImage.slice(0, 90)}`);
      }
    }
    if (big) {
      offHue(el, "fill", rgba(cs.backgroundColor));
      for (const g of gradientColours(cs.backgroundImage)) offHue(el, "fill", g);
      for (const side of ["Top", "Right", "Bottom", "Left"])
        if (parseFloat(cs[`border${side}Width`]) > 0 && cs[`border${side}Style`] !== "none") offHue(el, "border", rgba(cs[`border${side}Color`]));
    }
    if (textOf(el)) offHue(el, "text", rgba(cs.color));
  }

  // e. contrast of text against the effective background (ancestors' fills composed; gradients:
  // the worst stop). Text over images is skipped.
  const bgCache = new Map();
  function backgrounds(el) {
    if (bgCache.has(el)) return bgCache.get(el);
    let res;
    if (!el || el.nodeType !== 1) res = [[255, 255, 255, 1]];
    else {
      const cs = getComputedStyle(el);
      if (/url\(/.test(cs.backgroundImage)) res = null;
      else {
        const under = backgrounds(el.parentElement);
        if (under === null) res = null;
        else {
          const grads = gradientColours(cs.backgroundImage);
          const own = rgba(cs.backgroundColor);
          if (grads.length) res = grads.flatMap((g) => under.map((u) => over(g, over(own, u))));
          else res = own[3] > 0 ? under.map((u) => over(own, u)) : under;
        }
      }
    }
    bgCache.set(el, res);
    return res;
  }
  let lowContrast = 0;
  for (const el of all) {
    const t = textOf(el);
    if (!t || el.closest("input, textarea, select, option, mark, kbd")) continue;
    if (el.matches(":disabled")) continue;
    const cs = getComputedStyle(el);
    const bgs = backgrounds(el);
    if (!bgs) continue;
    let opacity = 1;
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) opacity *= parseFloat(getComputedStyle(e).opacity);
    const fg0 = rgba(cs.color);
    const fs = parseFloat(cs.fontSize), bold = parseInt(cs.fontWeight) >= 700;
    const need = fs >= 24 || (fs >= 18.66 && bold) ? 3 : 4.5;
    let worst = Infinity, worstBg;
    for (const b of bgs) {
      const fg = over([...fg0.slice(0, 3), fg0[3] * opacity], b);
      const c = ratio(fg, b);
      if (c < worst) { worst = c; worstBg = b; }
    }
    if (worst < need - 0.05) {
      lowContrast++;
      if (lowContrast <= 8)
        add("contrast", el, `"${t.slice(0, 24)}" ${hex(over([...fg0.slice(0, 3), fg0[3] * opacity], worstBg))} on ${hex(worstBg)} = ${worst.toFixed(2)}:1 (needs ${need}:1)`);
    }
  }
  if (lowContrast > 8) add("contrast", null, `${lowContrast - 8} more low-contrast texts`);

  // f. overlapping controls in the header.
  // Links inside the closed phone menu (<details>) still have a box; checkVisibility knows they are not drawn.
  const header = document.querySelector("body > header, .ds-header, .as-header");
  if (header) {
    const ctl = [...header.querySelectorAll("a, button, input, select")].filter((e) => visible(e) && e.checkVisibility({ contentVisibilityAuto: true }) && !ignored(e));
    for (let i = 0; i < ctl.length; i++)
      for (let j = i + 1; j < ctl.length; j++) {
        if (ctl[i].contains(ctl[j]) || ctl[j].contains(ctl[i])) continue;
        const a = ctl[i].getBoundingClientRect(), b = ctl[j].getBoundingClientRect();
        const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (w > 2 && h > 2) add("overlap", ctl[i], `overlaps ${selOf(ctl[j])} by ${Math.round(w)}×${Math.round(h)}px`);
      }
  }

  // g. broken images (same origin only; remote ones are reported as warnings by the caller).
  for (const img of document.images) {
    if (img.complete && img.naturalWidth === 0 && img.currentSrc) {
      const same = new URL(img.currentSrc, location.href).origin === location.origin;
      add(same ? "image" : "image-remote", img, `did not load: ${img.currentSrc.slice(0, 120)}`);
    }
  }
  return { accent: hex(accent), findings };
}

// ---------- run ----------
const pages = discover();
console.log(`serving ${dist} at ${site}/ — ${pages.length} pages × ${widths.length} widths`);
const browser = await chromium.launch({ channel: "chrome" });
const results = [];

async function runOne(pg, width) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  // "Failed to load resource" repeats a failed response without its URL; the response handler below
  // reports those with the URL (and leaves out the 404 page's own status).
  page.on("console", (m) => { if (m.type() === "error" && !m.text().startsWith("Failed to load resource")) errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push("page error: " + e.message));
  page.on("response", (r) => {
    const u = r.url();
    if (r.status() >= 400 && u.startsWith(origin) && !(pg.name === "404" && r.request().isNavigationRequest()))
      errors.push(`HTTP ${r.status()} ${u.slice(origin.length)}`);
  });
  page.on("requestfailed", (r) => { if (r.url().startsWith(origin)) errors.push(`failed ${r.url().slice(origin.length)}`); });
  const url = site + pg.path;
  const res = { page: pg.name, path: pg.path, width, findings: [], warnings: [] };
  try {
    await page.goto(url, { waitUntil: "load", timeout: 30000 });
    if (injectCss) await page.addStyleTag({ content: injectCss });
    // Lazy images load only when near the window; load them all before checking.
    await page.evaluate(() => document.querySelectorAll("img[loading=lazy]").forEach((i) => (i.loading = "eager")));
    await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(150);
    const r = await page.evaluate(inPageChecks);
    res.accent = r.accent;
    for (const f of r.findings) (f.check === "image-remote" ? res.warnings : res.findings).push(f);
    for (const e of errors) res.findings.push({ check: "console", sel: "", msg: e.slice(0, 200) });
    const shot = `shots/${pg.name}-${width}.jpg`;
    const fullH = await page.evaluate(() => document.documentElement.scrollHeight);
    await page.screenshot({
      path: join(outDir, shot), type: "jpeg", quality: 70, fullPage: true,
      clip: { x: 0, y: 0, width, height: Math.min(fullH, Number(opt["max-shot-height"])) },
    });
    res.shot = shot;
  } catch (e) {
    res.findings.push({ check: "load", sel: "", msg: String(e.message || e).split("\n")[0] });
  }
  await ctx.close();
  // allowlist: entries { check, page?, width?, match? } (match: substring of sel or msg)
  res.allowed = [];
  res.findings = res.findings.filter((f) => {
    const ok = allow.some((a) => a.check === f.check && (!a.page || a.page === res.page) && (!a.width || a.width === width) &&
      (!a.match || f.sel.includes(a.match) || f.msg.includes(a.match)));
    if (ok) res.allowed.push(f);
    return !ok;
  });
  results.push(res);
  const tag = res.findings.length ? `FAIL ${res.findings.length}` : "ok";
  console.log(`${tag.padEnd(7)} ${pg.name}@${width}`);
}

const jobs = pages.flatMap((p) => widths.map((w) => [p, w]));
const conc = Number(opt.concurrency);
await Promise.all(Array.from({ length: conc }, async () => { while (jobs.length) await runOne(...jobs.shift()); }));
await browser.close();
server.close();

// ---------- report ----------
const order = new Map(pages.map((p, i) => [p.name, i]));
results.sort((a, b) => order.get(a.page) - order.get(b.page) || a.width - b.width);
const failures = results.flatMap((r) => r.findings.map((f) => ({ page: r.page, width: r.width, ...f })));
const byCheck = {};
for (const f of failures) byCheck[f.check] = (byCheck[f.check] || 0) + 1;
writeFileSync(join(outDir, "report.json"), JSON.stringify({ dist, base, widths, byCheck, failures, results }, null, 2));

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const rows = pages.map((p) => {
  const cells = widths.map((w) => {
    const r = results.find((x) => x.page === p.name && x.width === w);
    const bad = r?.findings.length;
    const list = (r?.findings ?? []).map((f) => `<li><b>${esc(f.check)}</b> ${esc(f.msg)}${f.sel ? ` <code>${esc(f.sel)}</code>` : ""}</li>`).join("");
    return `<td class="${bad ? "bad" : "ok"}">${r?.shot ? `<a href="${r.shot}"><img loading="lazy" src="${r.shot}" alt=""></a>` : ""}
      <div class="st">${bad ? `${bad} problem(s)` : "ok"}</div>${list ? `<ul>${list}</ul>` : ""}</td>`;
  }).join("");
  return `<tr><th><a href="${esc(site + p.path)}">${esc(p.name)}</a><br><small>${esc(p.path)}</small></th>${cells}</tr>`;
}).join("\n");
writeFileSync(join(outDir, "index.html"), `<!doctype html><meta charset="utf-8"><title>Layout check</title>
<style>body{font:14px system-ui,sans-serif;margin:1rem}table{border-collapse:collapse}th,td{border:1px solid #ccc;padding:.4rem;vertical-align:top}
td{width:220px}td img{width:200px;max-height:360px;object-fit:cover;object-position:top;display:block;border:1px solid #ddd}
td.bad{background:#fff0f0}td.ok .st{color:#176d2c}td.bad .st{color:#a40000;font-weight:600}ul{margin:.3rem 0 0;padding-left:1rem;font-size:12px}code{font-size:11px;color:#555}</style>
<h1>Layout check</h1><p>${esc(dist)} (base ${esc(base)}) — ${failures.length} problem(s) ${esc(JSON.stringify(byCheck))}. Screenshots are cut at ${opt["max-shot-height"]}px.</p>
<table><tr><th>page</th>${widths.map((w) => `<th>${w}px</th>`).join("")}</tr>${rows}</table>`);

console.log(`\n${failures.length} problem(s) ${JSON.stringify(byCheck)}\ncontact sheet: ${join(outDir, "index.html")}`);
process.exit(failures.length ? 1 : 0);
