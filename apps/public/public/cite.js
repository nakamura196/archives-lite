// Cite block on record pages (src/components/Cite.astro): adds today's date as the access date
// and a button that copies the line.
(() => {
  const p = document.querySelector(".cite-text");
  if (!p) return;
  const d = new Date();
  const text = `${p.dataset.text}（${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日閲覧）`;
  p.textContent = text;
  if (!navigator.clipboard) return;
  const b = document.createElement("button");
  b.type = "button";
  b.className = "ds-btn ds-btn--sm";
  b.textContent = "コピー";
  b.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(text);
      b.textContent = "コピーしました";
    } catch {
      b.textContent = "コピーできませんでした";
    }
    setTimeout(() => (b.textContent = "コピー"), 2000);
  });
  p.after(b);
})();
