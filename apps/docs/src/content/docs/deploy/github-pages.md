---
title: GitHub Pages
description: The default host for the static site, with its limits and how to build under a sub-path.
---

GitHub Pages is the default host, as it is for CollectionBuilder.

:::tip
With the template, none of the steps below is needed: set *Settings → Pages → Source* to **GitHub Actions** and the workflow in `.github/workflows/pages.yml` does the rest. See [Getting started](../../getting-started/). This page explains what the workflow does.
:::

- Free, but the site is **public**. Restricting readers needs GitHub Enterprise Cloud.
- Limits (docs.github.com, checked 2026-12-10): the site up to 1 GB, a soft limit of 100 GB of traffic per month, a deploy must finish in 10 minutes.
- No limit on the number of files. A test with 40,000 records produced 218 MB.
- Without a custom domain the site is at `<owner>.github.io/<repo>/`, so the build needs a base path (below).

## Building under a sub-path

A project site lives under `/<repo>/`, not at the root. Two environment variables tell the build about this:

- `BASE_PATH=/<repo>/` is the sub-path. Every link, script request, sitemap entry and generated file (IIIF manifests, RiC-O) carries it. The default is `/`, the site root. Leave it unset for a custom domain.
- `PUBLIC_SITE_URL=https://<owner>.github.io` is the address of the host, without the sub-path. It is used for canonical links, the sitemap and the identifiers in IIIF manifests.

For example, for `https://example-owner.github.io/my-archive/`:

```
BASE_PATH=/my-archive/ PUBLIC_SITE_URL=https://example-owner.github.io npm run build -w apps/public
```

The output (`apps/public/dist`, or the folder in `OUT_DIR`) is what you publish.

The workflow `pages.yml` sets these for you: `BASE_PATH=/<repository>/`, or `/` when the repository is named `<owner>.github.io`, and `PUBLIC_SITE_URL=https://<owner>.github.io`. It then runs `npm ci`, `npm test` and `npm run build:site`, and publishes the result with the official Pages actions, pinned by commit. For a custom domain, set the domain in *Settings → Pages* and change the two values in the workflow.

**Remote images and their sizes.** For an image given by URL (column `image`), the build needs its width and height: they are written on the `<img>` tag and into the IIIF manifest the site generates for it. Fetching thousands of sizes from another server is slow and loads that server, so fetch them once, apart from the build, and commit the result:

```sh
node scripts/fetch-image-sizes.mjs site
```

This writes `site/image-sizes.json`, fetching 4 images at a time; run it again to resume or to retry failures. Set `IMAGE_SIZES=cache-only` on the build (the demo workflow does) so that it never fetches a size and uses only this file. An image missing from the file is still shown, but without a size and without a generated IIIF manifest.

**The image shown when a page is shared.** A record with a picture shows its first picture when its link is shared on social media or in chat (Open Graph). A small one, under 600 px wide, is shown as a small card beside the text. Every other page shows the site's image. By default this is a generic picture without the site's name. To make one with the name and agency from `site.yml`, run this once and commit the result:

```sh
node scripts/make-og-image.mjs site
```

This writes `site/og-image.png` (1200×630). You may put any PNG of that size there instead, such as one drawn by your designer. The script needs a Japanese font installed (it tries Hiragino Sans, then Noto Sans CJK JP; choose another with `--font`). The build itself draws nothing.

Two things to know:

- **`robots.txt` has no effect under a sub-path.** Crawlers read only `https://<owner>.github.io/robots.txt`, at the root of the domain, which you do not control. The file is still written, and the sitemap is still reachable at `/<repo>/sitemap.xml`.
- **`404.html` is served only at the root of the repository's site.** GitHub Pages shows the 404 page for unknown addresses, but its links are written with the base path, so check them on your own site.

The client scripts (search, the search palette, the collection tree, the name filter) were checked by reading the code, not run in a browser under a sub-path. Try them on your site after the first deploy.
