// The "拡大して見る" buttons (components/ViewerButton.astro). Only this small file is loaded with the page;
// the viewer and OpenSeadragon are fetched on the first press.
const opened = new Map();
for (const b of document.querySelectorAll("button[data-viewer]")) {
  b.hidden = false;
  b.addEventListener("click", async () => {
    if (opened.has(b)) return opened.get(b)();
    const { openViewer } = await import("./viewer.js");
    if (opened.has(b)) return; // pressed twice while loading
    b.setAttribute("aria-expanded", "true");
    opened.set(b, openViewer(b.parentElement, b.dataset.viewer, b.dataset.viewerTitle ?? "", () => {
      opened.delete(b);
      b.setAttribute("aria-expanded", "false");
      b.focus();
    }));
  });
}
