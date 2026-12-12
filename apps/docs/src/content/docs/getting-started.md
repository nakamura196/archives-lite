---
title: Getting started
description: Make your own archive site from the template, with a CSV file, GitHub Actions and GitHub Pages.
---

%%PRODUCT%% turns a CSV file that describes an archive into a static website. Nothing runs on a server when visitors browse, and you do not need to install anything.

## The short path

1. **Use the template.** Open the template repository on GitHub and choose *Use this template → Create a new repository*. Name it after your site (for example `my-archive`).
2. **Turn on GitHub Pages.** In your new repository open *Settings → Pages* and set *Source* to **GitHub Actions**. This is done once.
3. **Edit your data.** The folder `site/` holds your data: `records.csv`, `site.yml` and, optionally, `about.md`, `news.md` and `display.yml`. Open `site/records.csv` on GitHub and use the pencil button to edit it in the browser. Or build the file in Excel or Google Sheets and upload it with *Add file → Upload files* (see [Excel and character encoding](../data/excel/)).
4. **Commit.** Every change to `site/` starts the workflow *Deploy to GitHub Pages*. You can follow it in the *Actions* tab. It takes a few minutes.
5. **Open the site.** The address is `https://<your-name>.github.io/<repository>/`. It is also shown at the end of the workflow run.

The files in `site/` at the start are a sample. Replace them with your own.

:::note
A repository named `<your-name>.github.io` is published at `https://<your-name>.github.io/` (without the repository name). The workflow detects this by itself.
:::

## What the workflow does

On each change it installs the project, runs the tests, converts `site/records.csv` into the data the site reads, builds the static pages (tree browsing, record pages, search, downloads, IIIF manifests) and publishes them.

If the CSV has a mistake (an unknown level, a missing parent, a duplicated id), the build stops and the *Actions* log lists every problem with the file, the row and the column. The previous site stays online. See [CSV columns](../data/columns/).

## What is in the site folder

| File | Required | Purpose |
|---|---|---|
| `records.csv` | yes | One row per fonds, series, file or item. [CSV columns](../data/columns/) |
| `site.yml` | no | Name, language, theme, extra agent roles. [Site configuration](../configuration/) |
| `about.md` | no | Text of the About page. [Display, About and news pages](../display/) |
| `news.md` | no | News; the latest three appear on the top page. [Display, About and news pages](../display/) |
| `display.yml` | no | Which fields to show, the header menu, the footer links, the colours. [Display, About and news pages](../display/) |
| `agents.csv`, `subjects.csv`, `files.csv` | no | Details of people, subjects and files. [CSV columns](../data/columns/) |
| `images/` | no | Image files named in the `image` column. [Images](../data/images/) |

## Running it on your own computer (optional)

Node.js 22 or later and npm are needed.

```
npm ci
npm run build:site
```

`npm run build:site` reads `site/` (or the folder in `SITE_DIR`) and writes the site to `apps/public/dist` (or `OUT_DIR`). To check a CSV without building, run `node scripts/build-from-csv.mjs site --check`.

To look at the result, serve the folder and open `http://localhost:8000/`:

```
python3 -m http.server 8000 --directory apps/public/dist
```

The Data page (`/data/`) links to an example of every export: EAD3, MARCXML, MODS, METS, JSON and RiC-O. The EAD3, MARCXML and RiC-O files (and MODS and METS, for collections with files) are also linked at the foot of each record page. The sample in `samples/fixture` has most fields filled in, so it shows well what goes where:

```
SITE_DIR=samples/fixture npm run build:site
```

What each column becomes is in the [Standards crosswalk](../data/crosswalk/).

Cloudflare is needed only for the separate [editor app](../editor/), not for this path.
