---
title: Cloudflare
description: Hosting the static site on Cloudflare, and restricting viewers with Access.
---

Cloudflare's free plan can host the static site.

- A deployment may contain at most **20,000 files**. One page per record means about 18,000 records at most; a build with 40,000 records (44,839 files) cannot be deployed this way.
- A single file may be at most **25 MiB**. The data files of a very large collection (EAD3, EAD 2002, JSON, RiC-O) can pass this. The build for Cloudflare (`HOSTING=cloudflare`, the default of `npm run build -w apps/public`) then prints a warning with the name and size of each such file. It does not stop, but the upload would fail. Split the collection, or use another host. `npm run build:site` builds for a plain static host by default, so set `HOSTING=cloudflare` there to get the check.
- **Cloudflare Access** can restrict who may view the site (free for up to 50 users). Use it to keep a site private while the data is checked, and remove it when the data may be published.

:::caution[Planned — not implemented yet]
A documented, repeatable deployment recipe for the template is not written yet.
:::
