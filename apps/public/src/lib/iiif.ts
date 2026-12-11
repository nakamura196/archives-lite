// IIIF Presentation 3 manifests, one per record that has images. The shape follows
// StaticIIIF::Manifest#to_v3 (static_iiif gem): canvas ids are <manifest base>/canvas/p<n>,
// then <canvas>/page and <canvas>/page/image. Files with an Image API service (CSV column
// iiif_info) get that service on the painting body, so viewers can deep-zoom; other image files
// are used as they are. Nothing is fetched at build time: sizes come from the export.
import type { ArchivalRecord, DigitalObject, ExportDigitalObject } from "@archives-lite/core";
import { LEVEL_LABELS, label } from "@archives-lite/core";
import { agentsOf, subjectsOf, filesOf, fileUrl, isManifestImage, recordHref, manifestPath } from "./data.ts";
import { agencyName, siteRoot, absoluteUrl, lang } from "./site.ts";

const CONTEXT = "http://iiif.io/api/presentation/3/context.json";
// Field names and the provider are Japanese ("ja"), like the interface; the record's own text is Japanese too.
const L = "ja";
const lm = (...values: string[]) => ({ [L]: values });
const format = (d: DigitalObject, url: string) =>
  /^image\//i.test(d.mime ?? "") ? d.mime! : /\.png(\?|#|$)/i.test(url) ? "image/png" : "image/jpeg";

/** The Image API service of a file, from the CSV build's export (D1 exports never have one). */
export function imageService(d: DigitalObject) {
  const e = d as ExportDigitalObject;
  if (!e.iiif_service || !/^https?:\/\//i.test(e.iiif_service)) return null;
  return { base: e.iiif_service.replace(/\/+$/, ""), v2: e.iiif_service_type === "ImageService2" };
}

/**
 * A small image from the service. "/full/<w>,/0/default.jpg" is valid in Image API 2 and 3 and needs
 * only level 1 (sizeByW), which is what the manifest claims. Null without a service or a known size.
 */
export function serviceThumb(d: DigitalObject, w = 200) {
  const svc = imageService(d);
  if (!svc || !d.width || !d.height) return null;
  const width = Math.min(w, d.width);
  return { url: `${svc.base}/full/${width},/0/default.jpg`, width, height: Math.max(1, Math.round((d.height * width) / d.width)) };
}

/** An external IIIF manifest file (CSV column iiif_manifest): linked as it is, never regenerated. */
export const isExternalManifest = (d: DigitalObject) => !!(d as ExportDigitalObject).iiif_manifest;

/** Link to open a manifest in Mirador (same viewer as the record page uses for its own manifest). */
export const miradorLink = (manifestUrl: string) => `https://projectmirador.org/embed/?iiif-content=${encodeURIComponent(manifestUrl)}`;

export function manifestImages(recordId: number) {
  return filesOf(recordId).flatMap((d) => {
    const url = fileUrl(d);
    return url && isManifestImage(d) ? [{ d, id: absoluteUrl(url), width: d.width!, height: d.height!, format: format(d, url) }] : [];
  });
}

// The service block differs between Image API versions: v2 uses @id/@type and a profile URI, v3 uses id/type and a level name.
const serviceBlock = (d: DigitalObject) => {
  const svc = imageService(d);
  if (!svc) return {};
  return {
    service: [svc.v2
      ? { "@id": svc.base, "@type": "ImageService2", profile: "level1" }
      : { id: svc.base, type: "ImageService3", profile: "level1" }],
  };
};

export function buildManifest(r: ArchivalRecord) {
  const images = manifestImages(r.id);
  if (images.length === 0) return null;
  const id = absoluteUrl(manifestPath(r.id));
  const base = id.replace(/\/[^/]*$/, "");
  const home = absoluteUrl(recordHref(r));

  // Pairs of [label, value]; empty values are left out. Agents with the same label are joined.
  const people = new Map<string, string[]>();
  for (const { role, agent } of agentsOf(r.id)) {
    const k = role === "creator" ? "作成者" : "関係者";
    people.set(k, [...(people.get(k) ?? []), agent.name]);
  }
  const pairs: [string, string | null][] = [
    ["識別子", r.identifier],
    ["年代", r.date_expression],
    ["階層", label(LEVEL_LABELS, r.level, lang)],
    ["数量", r.extent],
    ...[...people].map(([k, names]): [string, string] => [k, names.join("、")]),
    ["主題", subjectsOf(r.id).map((s) => s.term).join("、") || null],
  ];
  const metadata = pairs.filter(([, v]) => v && v.trim()).map(([k, v]) => ({ label: lm(k), value: { none: [v!] } }));

  const first = images[0];
  const firstThumb = serviceThumb(first.d);
  return {
    "@context": CONTEXT,
    id,
    type: "Manifest",
    label: lm(r.title),
    ...(r.scope_content?.trim() ? { summary: lm(r.scope_content) } : {}),
    ...(metadata.length ? { metadata } : {}),
    requiredStatement: { label: lm("所蔵"), value: { none: [agencyName] } },
    homepage: [{ id: home, type: "Text", label: lm(r.title), format: "text/html" }],
    thumbnail: [firstThumb
      ? { id: firstThumb.url, type: "Image", format: "image/jpeg", width: firstThumb.width, height: firstThumb.height }
      : { id: first.id, type: "Image", format: first.format, width: first.width, height: first.height }],
    provider: [{ id: siteRoot, type: "Agent", label: lm(agencyName), homepage: [{ id: siteRoot, type: "Text", label: lm(agencyName), format: "text/html" }] }],
    items: images.map((img, i) => {
      const canvas = `${base}/canvas/p${i + 1}`;
      // Files imported from ArchivesSpace often share one title (one per volume, not per page);
      // then the viewer's page list would repeat it, so the number is added.
      const title = img.d.title?.trim();
      const shared = title && images.some((o, j) => j !== i && o.d.title?.trim() === title);
      return {
        id: canvas,
        type: "Canvas",
        label: { none: [title ? (shared ? `${title} ${i + 1}` : title) : String(i + 1)] },
        width: img.width,
        height: img.height,
        items: [{
          id: `${canvas}/page`,
          type: "AnnotationPage",
          items: [{
            id: `${canvas}/page/image`,
            type: "Annotation",
            motivation: "painting",
            target: canvas,
            body: { id: img.id, type: "Image", format: img.format, width: img.width, height: img.height, ...serviceBlock(img.d) },
          }],
        }],
      };
    }),
  };
}
