---
title: GitHub Pages
description: 静的サイトの既定の公開先と、その制限、サブパスでのビルド方法を説明します。
---

既定の公開先は GitHub Pages です。CollectionBuilder と同じです。

:::tip
テンプレートを使えば、以下の手順は要りません。*Settings → Pages → Source* を **GitHub Actions** にすると、`.github/workflows/pages.yml` のワークフローが残りを行います。[はじめに](../../getting-started/)を参照してください。このページは、ワークフローが何をしているかの説明です。
:::

- 無料ですが、サイトは**一般に公開**されます。閲覧者を限るには GitHub Enterprise Cloud が必要です。
- 制限（docs.github.com、2026-12-10 に確認）: サイトは 1 GB まで、通信量は月 100 GB が目安（ソフトリミット）、デプロイは 10 分以内に終わる必要があります。
- ファイル数の上限はありません。40,000 件の記述のテストでは 218 MB でした。
- 独自ドメインがない場合、サイトは `<owner>.github.io/<repo>/` に置かれるため、ビルド時にベースパスを指定します（下記）。

## サブパスでビルドする

プロジェクトのサイトは、ルートではなく `/<repo>/` の下に置かれます。ビルドには、次の 2 つの環境変数で知らせます。

- `BASE_PATH=/<repo>/` はサブパスです。すべてのリンク、スクリプトの読み込み、サイトマップ、生成されるファイル（IIIF マニフェストや RiC-O）に、この接頭辞が付きます。既定は `/`（サイトのルート）です。独自ドメインなら、指定しません。
- `PUBLIC_SITE_URL=https://<owner>.github.io` は、サブパスを含まないホストのアドレスです。正規 URL（canonical）、サイトマップ、IIIF マニフェストの識別子に使われます。

たとえば `https://example-owner.github.io/my-archive/` なら、次のようにします。

```
BASE_PATH=/my-archive/ PUBLIC_SITE_URL=https://example-owner.github.io npm run build -w apps/public
```

できあがった `apps/public/dist`（`OUT_DIR` を指定した場合はそのフォルダ）を公開します。

ワークフロー `pages.yml` が、これらを設定します。`BASE_PATH=/<リポジトリ名>/`（リポジトリ名が `<owner>.github.io` のときは `/`）と、`PUBLIC_SITE_URL=https://<owner>.github.io` です。そのうえで `npm ci`、`npm test`、`npm run build:site` を実行し、公式の Pages 用アクションで公開します。アクションはコミットで固定してあります。独自ドメインにするときは、*Settings → Pages* でドメインを設定し、ワークフローのこの 2 つの値を変えます。

注意点が 2 つあります。

- **サブパスでは `robots.txt` は効きません。** 検索エンジンが読むのはドメインの直下の `https://<owner>.github.io/robots.txt` だけで、これは自分では管理できません。ファイルは作られ、サイトマップは `/<repo>/sitemap.xml` で引き続き読めます。
- **`404.html` は、サイトの直下でだけ表示されます。** 存在しないアドレスには GitHub Pages が 404 ページを出しますが、そのリンクにはベースパスが付いているので、自分のサイトで確かめてください。

ブラウザ側のスクリプト（検索、検索パレット、階層ツリー、名前の絞り込み）は、コードを読んで確かめただけで、サブパスのブラウザでは動かしていません。最初の公開のあとに、実際に動かして確認してください。
