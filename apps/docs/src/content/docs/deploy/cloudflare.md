---
title: Cloudflare
description: Hosting the static site on Cloudflare, and restricting viewers with Access.
---

Cloudflare's free plan can host the static site.

- A deployment may contain at most **20,000 files**. One page per record means about 18,000 records at most; a build with 40,000 records (44,839 files) cannot be deployed this way.
- **Cloudflare Access** can restrict who may view the site (free for up to 50 users). Use it to keep a site private while the data is checked, and remove it when the data may be published.

:::caution[Planned — not implemented yet]
A documented, repeatable deployment recipe for the template is not written yet.
:::
