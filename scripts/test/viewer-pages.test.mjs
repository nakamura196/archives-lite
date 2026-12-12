import { test } from "node:test";
import assert from "node:assert/strict";
import { manifestPages, onThisSite } from "../../apps/public/public/viewer/pages.js";

const v3 = (...bodies) => ({
  id: "https://site.example/iiif/3/1/manifest.json", type: "Manifest",
  items: bodies.map((body, i) => ({
    type: "Canvas", label: { none: [`p${i + 1}`] },
    items: [{ type: "AnnotationPage", items: [{ type: "Annotation", motivation: "painting", body }] }],
  })),
});

test("Presentation 3: plain image, v2 and v3 services, Choice", () => {
  assert.deepEqual(manifestPages(v3(
    { id: "https://site.example/files/a.jpg", type: "Image" },
    { id: "https://e.org/i/full/max/0/default.jpg", type: "Image", service: [{ id: "https://e.org/i/", type: "ImageService3" }] },
    { id: "https://e.org/j.jpg", type: "Image", service: [{ "@id": "https://e.org/j", "@type": "ImageService2" }] },
    { type: "Choice", items: [{ id: "https://e.org/k.jpg", type: "Image" }, { id: "https://e.org/l.jpg", type: "Image" }] },
  )), [
    { label: "p1", info: null, image: "https://site.example/files/a.jpg" },
    { label: "p2", info: "https://e.org/i/info.json", image: "https://e.org/i/full/max/0/default.jpg" },
    { label: "p3", info: "https://e.org/j/info.json", image: "https://e.org/j.jpg" },
    { label: "p4", info: null, image: "https://e.org/k.jpg" },
  ]);
});

test("Presentation 2, as published by the National Archives of Japan", () => {
  const m = { "@type": "sc:Manifest", sequences: [{ canvases: [
    { "@type": "sc:Canvas", label: "C1", images: [{ resource: { "@id": "https://e.org/x.jpg", "@type": "dctypes:Image",
      service: { "@id": "https://e.org/x.jp2", "@context": "http://iiif.io/api/image/2/context.json", profile: "http://iiif.io/api/image/2/level1.json" } } }] },
    { "@type": "sc:Canvas", label: [{ "@value": "two", "@language": "en" }, { "@value": "二", "@language": "ja" }], images: [] },
  ] }] };
  assert.deepEqual(manifestPages(m), [{ label: "C1", info: "https://e.org/x.jp2/info.json", image: "https://e.org/x.jpg" }]);
});

test("a service that is not an Image API service is not used; other documents give no pages", () => {
  const login = { "@id": "https://e.org/login", profile: "http://iiif.io/api/auth/1/login" };
  assert.equal(manifestPages(v3({ id: "https://e.org/a.jpg", type: "Image", service: [login] }))[0].info, null);
  assert.deepEqual(manifestPages({ type: "Collection", items: [{ type: "Manifest", id: "x" }] }), []);
  assert.deepEqual(manifestPages({}), []);
});

test("own images follow the address the site is read from; outside images do not", () => {
  const pages = manifestPages(v3({ id: "https://site.example/files/a.jpg" }, { id: "https://e.org/b.jpg" }));
  assert.deepEqual(onThisSite(pages, "https://site.example/iiif/3/1/manifest.json", "http://localhost:4321").map((p) => p.image),
    ["http://localhost:4321/files/a.jpg", "https://e.org/b.jpg"]);
});
