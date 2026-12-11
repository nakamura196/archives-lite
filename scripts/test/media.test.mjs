import { test } from "node:test";
import assert from "node:assert/strict";
import { detectMedia, youtubeId, vimeoId, formatSize } from "../../apps/public/src/lib/media.ts";

const kind = (d, href) => detectMedia(d, href).kind;

test("MIME type wins, extension is the fallback", () => {
  assert.equal(kind({ mime: "application/pdf" }, "/files/x"), "pdf");
  assert.equal(kind({ mime: "audio/mpeg" }, "/files/x"), "audio");
  assert.equal(kind({ mime: "video/mp4" }, "/files/x"), "video");
  assert.equal(kind({ mime: "image/png" }, "/files/x"), "image");
  assert.equal(kind({ mime: "application/octet-stream", url: "https://e.org/a.MP3?x=1" }, "https://e.org/a.MP3?x=1"), "audio");
  assert.equal(kind({ url: "https://e.org/doc.pdf#page=2" }, "https://e.org/doc.pdf#page=2"), "pdf");
  assert.equal(kind({ r2_key: "a/b/clip.webm" }, "/files/a/b/clip.webm"), "video");
  assert.equal(kind({ url: "https://e.org/a.zip" }, "https://e.org/a.zip"), "other");
  assert.equal(kind({}, "/files/noext"), "other");
});

test("YouTube ids", () => {
  const id = "dQw4w9WgXcQ";
  for (const u of [`https://www.youtube.com/watch?v=${id}&t=3`, `https://youtu.be/${id}`, `https://www.youtube.com/embed/${id}`, `https://youtube.com/shorts/${id}`]) {
    assert.equal(youtubeId(u), id, u);
  }
  assert.equal(youtubeId("https://www.youtube.com/watch?v=short"), null);
  assert.equal(youtubeId("https://evil.example/watch?v=" + id), null);
  assert.equal(youtubeId("not a url"), null);
  const m = detectMedia({ url: `https://youtu.be/${id}` }, `https://youtu.be/${id}`);
  assert.equal(m.kind, "youtube");
  assert.equal(m.embed, `https://www.youtube-nocookie.com/embed/${id}`);
});

test("Vimeo ids and dnt", () => {
  assert.deepEqual(vimeoId("https://vimeo.com/76979871"), { id: "76979871" });
  assert.deepEqual(vimeoId("https://vimeo.com/76979871/abcdef0123"), { id: "76979871", hash: "abcdef0123" });
  assert.deepEqual(vimeoId("https://player.vimeo.com/video/76979871?h=ab12"), { id: "76979871", hash: "ab12" });
  assert.equal(vimeoId("https://vimeo.com/channels/staffpicks"), null);
  assert.equal(vimeoId("https://notvimeo.com/123"), null);
  const m = detectMedia({ url: "https://vimeo.com/76979871" }, "https://vimeo.com/76979871");
  assert.equal(m.embed, "https://player.vimeo.com/video/76979871?dnt=1");
});

test("stored files are never treated as video-site links; file name and size", () => {
  const m = detectMedia({ r2_key: "x/%E3%81%82.zip", size: 1536 }, "/files/x/%E3%81%82.zip");
  assert.equal(m.kind, "other");
  assert.equal(m.fileName, "x/%E3%81%82.zip".split("/").pop() && "あ.zip");
  assert.equal(m.size, 1536);
  assert.equal(formatSize(1536), "1.5 KB");
  assert.equal(formatSize(5 * 1024 * 1024), "5.0 MB");
  assert.equal(formatSize(null), null);
  assert.equal(formatSize(12), "12 B");
});
