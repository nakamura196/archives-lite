// Pure detection of what kind of media a digital object is, so pages can pick a viewer.
// No Astro or data imports: it is tested directly with node:test (scripts/test/media.test.mjs).

export type MediaKind = "image" | "pdf" | "audio" | "video" | "youtube" | "vimeo" | "other";

export interface MediaInput {
  mime?: string | null;
  url?: string | null;
  r2_key?: string | null;
  size?: number | null;
  title?: string | null;
}

export interface Media {
  kind: MediaKind;
  /** Link to the file itself (the href passed in). */
  href: string;
  /** Privacy-friendly iframe URL, for youtube and vimeo only. */
  embed?: string;
  /** File name taken from the key or URL path; null for video-site pages. */
  fileName: string | null;
  size: number | null;
}

const EXT: Record<string, MediaKind> = {
  jpg: "image", jpeg: "image", png: "image", gif: "image", webp: "image", avif: "image",
  pdf: "pdf",
  mp3: "audio", m4a: "audio", wav: "audio", ogg: "audio", oga: "audio", flac: "audio", aac: "audio", opus: "audio",
  mp4: "video", webm: "video", ogv: "video", mov: "video", m4v: "video",
};

const YT_HOSTS = /^(www\.|m\.|music\.)?youtube(-nocookie)?\.com$/i;
const ID11 = /^[A-Za-z0-9_-]{11}$/;

/** YouTube video id from watch, embed, shorts, live and youtu.be URLs; null if the URL is not one of those. */
export function youtubeId(raw: string): string | null {
  let u: URL;
  try { u = new URL(raw); } catch { return null; }
  let id: string | null = null;
  if (/^(www\.)?youtu\.be$/i.test(u.hostname)) id = u.pathname.split("/")[1] ?? null;
  else if (YT_HOSTS.test(u.hostname)) {
    const m = u.pathname.match(/^\/(?:embed|shorts|live|v)\/([^/]+)/);
    id = m ? m[1] : u.pathname === "/watch" ? u.searchParams.get("v") : null;
  }
  return id && ID11.test(id) ? id : null;
}

/** Vimeo video id (and unlisted-video hash, if any) from vimeo.com/<id>[/<hash>] and player.vimeo.com/video/<id>. */
export function vimeoId(raw: string): { id: string; hash?: string } | null {
  let u: URL;
  try { u = new URL(raw); } catch { return null; }
  if (!/^(www\.)?vimeo\.com$|^player\.vimeo\.com$/i.test(u.hostname)) return null;
  const m = u.pathname.match(/^\/(?:video\/)?(\d+)(?:\/([0-9a-f]+))?\/?$/i);
  if (!m) return null;
  const hash = m[2] ?? u.searchParams.get("h") ?? undefined;
  return { id: m[1], ...(hash ? { hash } : {}) };
}

const pathOf = (s: string) => s.split(/[?#]/)[0];
const ext = (s: string) => pathOf(s).match(/\.([A-Za-z0-9]+)$/)?.[1].toLowerCase() ?? "";
const nameOf = (s: string) => {
  const last = pathOf(s).split("/").filter(Boolean).pop();
  if (!last) return null;
  try { return decodeURIComponent(last); } catch { return last; }
};

/**
 * Detects the media kind. Order: video sites by host, then the MIME type, then the file extension.
 * `href` is the resolved file link (stored file path or external http(s) URL).
 */
export function detectMedia(d: MediaInput, href: string): Media {
  const size = typeof d.size === "number" && d.size >= 0 ? d.size : null;
  const source = d.r2_key ?? d.url ?? href;
  const base = { href, size };

  if (!d.r2_key) {
    const yt = youtubeId(href);
    if (yt) return { ...base, kind: "youtube", embed: `https://www.youtube-nocookie.com/embed/${yt}`, fileName: null };
    const vm = vimeoId(href);
    if (vm) {
      const q = new URLSearchParams({ dnt: "1" });
      if (vm.hash) q.set("h", vm.hash);
      return { ...base, kind: "vimeo", embed: `https://player.vimeo.com/video/${vm.id}?${q}`, fileName: null };
    }
  }

  const mime = (d.mime ?? "").toLowerCase().split(";")[0].trim();
  let kind: MediaKind | null = null;
  if (mime.startsWith("image/")) kind = "image";
  else if (mime === "application/pdf") kind = "pdf";
  else if (mime.startsWith("audio/")) kind = "audio";
  else if (mime.startsWith("video/")) kind = "video";
  // Without a usable MIME type (empty or generic octet-stream) fall back to the extension.
  if (!kind) kind = EXT[ext(source)] ?? EXT[ext(href)] ?? "other";
  return { ...base, kind, fileName: nameOf(source) };
}

/** "1.5 MB" style size; null when unknown. */
export function formatSize(n: number | null | undefined): string | null {
  if (typeof n !== "number" || !(n >= 0)) return null;
  if (n < 1024) return `${n} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let v = n / 1024, i = 0;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
  return `${v < 10 ? v.toFixed(1) : Math.round(v)} ${units[i]}`;
}
