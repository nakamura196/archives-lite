// The image viewer of a record, opened inside the page. Fetched by open.js only when a reader presses the button,
// together with OpenSeadragon (copied from the npm package at build time: src/pages/viewer/openseadragon.js.ts).
import { manifestPages, onThisSite } from "./pages.js";

const el = (tag, cls, text = "") => {
  const e = document.createElement(tag);
  e.className = cls;
  e.textContent = text;
  return e;
};

// A classic script: it sets window.OpenSeadragon. A failed load is forgotten, so the next press tries again.
let library;
const loadLibrary = () => library ??= new Promise((ok, ng) => {
  const s = document.createElement("script");
  s.src = new URL("./openseadragon.js", import.meta.url).href;
  s.onload = () => ok(window.OpenSeadragon);
  s.onerror = () => { library = undefined; s.remove(); ng(new Error("openseadragon.js")); };
  document.head.appendChild(s);
});

/** Builds the viewer right after `anchor` and returns the function that closes it. `onClose` runs on every close. */
export function openViewer(anchor, manifestUrl, title, onClose) {
  const root = el("div", "viewer");
  root.setAttribute("role", "group");
  root.setAttribute("aria-label", `画像ビューア: ${title}`);
  const bar = el("div", "viewer-bar");
  const stage = el("div", "viewer-stage");
  const status = el("span", "viewer-page");
  status.setAttribute("aria-live", "polite");
  const message = el("p", "viewer-message", "読み込んでいます…");
  message.setAttribute("role", "status");
  stage.hidden = true; // until there is a picture to show
  root.append(bar, stage, message);
  anchor.after(root);

  let osd = null;
  const button = (label, act) => {
    const b = el("button", "viewer-btn", label);
    b.type = "button";
    b.addEventListener("click", act);
    return b;
  };
  const say = (text) => { message.textContent = text; message.hidden = !text; };
  const close = () => {
    if (document.fullscreenElement === root) void document.exitFullscreen();
    osd?.destroy();
    osd = null;
    root.remove();
    onClose();
  };
  // Arrow keys move the picture here; they must not also open the previous or next record (palette.js).
  root.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Escape" && !document.fullscreenElement) close();
  });
  const closeButton = button("閉じる", close);
  bar.append(closeButton);
  closeButton.focus();
  void start();
  return close;

  async function start() {
    let pages;
    try {
      const res = await fetch(manifestUrl);
      if (!res.ok) throw new Error(String(res.status));
      const manifest = await res.json();
      pages = manifestPages(manifest);
      if (new URL(manifestUrl, location.href).origin === location.origin) {
        pages = onThisSite(pages, manifest.id, location.origin);
      }
    } catch {
      say("画像の情報を読み込めませんでした。所蔵機関のサーバが応答しないか、ほかのサイトからの読み込みを許していない可能性があります。「Mirador で開く」か「IIIF マニフェスト」のリンクをお試しください。");
      return;
    }
    if (!pages.length) {
      say("このマニフェストには、表示できる画像がありません。");
      return;
    }
    try {
      await loadLibrary();
    } catch {
      say("ビューアを読み込めませんでした。いちど閉じて、もう一度お試しください。");
      return;
    }
    if (!root.isConnected) return; // closed while loading

    stage.hidden = false;
    const viewer = (osd = window.OpenSeadragon({
      element: stage,
      // The default WebGL drawer left pictures blank at phone width (docs/notes/iiif.md, 2026-12-11).
      drawer: "canvas",
      showNavigationControl: false,
      showSequenceControl: false,
      visibilityRatio: 0.5,
      maxZoomPixelRatio: 2,
      gestureSettingsMouse: { clickToZoom: false, dblClickToZoom: true },
    }));

    let n = 0;
    let plain = false; // the current page is shown from the image file, not from tiles
    const prev = button("前へ", () => { if (n > 0) show(n - 1); });
    const next = button("次へ", () => { if (n < pages.length - 1) show(n + 1); });
    const source = (p) => (plain ? { type: "image", url: p.image } : p.info);
    function show(i) {
      n = i;
      plain = !pages[n].info;
      // aria-disabled, not disabled: a disabled button would drop the keyboard focus at the last page.
      prev.setAttribute("aria-disabled", String(n === 0));
      next.setAttribute("aria-disabled", String(n === pages.length - 1));
      const label = pages[n].label;
      status.textContent = `${n + 1} / ${pages.length}${label && label !== String(n + 1) ? `　${label}` : ""}`;
      say("読み込んでいます…");
      viewer.open(source(pages[n]));
    }
    viewer.addHandler("open", () => say(""));
    viewer.addHandler("open-failed", () => {
      // Without its tile service a page is shown from the image file.
      if (!plain && pages[n].image) { plain = true; viewer.open(source(pages[n])); return; }
      say("この画像を読み込めませんでした。「Mirador で開く」のリンクをお試しください。");
    });

    const zoom = (by) => { viewer.viewport.zoomBy(by); viewer.viewport.applyConstraints(); };
    const tools = [
      button("拡大", () => zoom(1.5)),
      button("縮小", () => zoom(1 / 1.5)),
      button("全体を表示", () => { viewer.viewport.goHome(); }),
    ];
    // Safari on the iPhone has no full screen for page elements: no button there.
    if (document.fullscreenEnabled) {
      tools.push(button("全画面", () => {
        if (document.fullscreenElement) void document.exitFullscreen();
        else void root.requestFullscreen();
      }));
    }
    bar.prepend(...(pages.length > 1 ? [prev, status, next] : []), ...tools);
    show(0);
  }
}
