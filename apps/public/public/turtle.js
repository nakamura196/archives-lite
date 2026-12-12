// Links to RiC-O files (a[data-turtle], record pages and the Data page): browsers save text/turtle
// instead of showing it. A plain click fetches the file and shows it as text in the same tab.
// The .ttl file and its media type stay as they are for RDF tools; without this script, or when
// the fetch fails, the link downloads the file as before.
(() => {
  for (const a of document.querySelectorAll("a[data-turtle]")) {
    a.addEventListener("click", async (e) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      try {
        const res = await fetch(a.href);
        if (!res.ok) throw new Error(String(res.status));
        location.href = URL.createObjectURL(new Blob([await res.text()], { type: "text/plain;charset=utf-8" }));
      } catch {
        location.href = a.href;
      }
    });
  }
})();
