---
title: はじめに
description: テンプレートから、CSV・GitHub Actions・GitHub Pages で自分のアーカイブサイトを作る手順です。
---

%%PRODUCT%% は、アーカイブの目録を書いた CSV ファイルから、静的なウェブサイトを作ります。閲覧する人がアクセスしても、サーバーでは何も処理されません。自分のパソコンに何かをインストールする必要もありません。

## いちばん短い手順

1. **テンプレートを使う。** GitHub のテンプレートのリポジトリを開き、*Use this template → Create a new repository* を選びます。名前はサイトにちなんだもの（例: `my-archive`）にします。
2. **GitHub Pages を有効にする。** 新しいリポジトリの *Settings → Pages* で、*Source* を **GitHub Actions** にします。最初に 1 回だけ行います。
3. **データを編集する。** `site/` フォルダがあなたのデータです。`records.csv`、`site.yml`、必要なら `about.md`、`news.md`、`display.yml` が入っています。GitHub 上で `site/records.csv` を開き、鉛筆のボタンでブラウザ上で編集できます。Excel や Google スプレッドシートで作ったファイルを、*Add file → Upload files* でアップロードしてもかまいません（[Excel と文字コード](../data/excel/)を参照）。
4. **コミットする。** `site/` を変更するたびに、ワークフロー *Deploy to GitHub Pages* が動きます。*Actions* タブで進み具合を見られます。数分かかります。
5. **サイトを開く。** アドレスは `https://<あなたの名前>.github.io/<リポジトリ名>/` です。ワークフローの実行画面の最後にも出ます。

最初から入っている `site/` のファイルは見本です。自分のファイルに置き換えてください。

:::note
`<あなたの名前>.github.io` という名前のリポジトリは、リポジトリ名なしの `https://<あなたの名前>.github.io/` で公開されます。ワークフローが自動で見分けます。
:::

## ワークフローがすること

変更のたびに、プロジェクトを準備し、テストを行い、`site/records.csv` をサイトが読む形に変換し、静的なページ（階層表示・各記述のページ・検索・ダウンロード・IIIF マニフェスト）を作って公開します。

CSV に誤り（未知のレベル、親がない、id の重複など）があると、ビルドは止まります。*Actions* のログに、問題のあるファイル・行・列がすべて出ます。前のサイトはそのまま公開されています。[CSV の列](../data/columns/)を参照してください。

## site フォルダの中身

| ファイル | 必須 | 用途 |
|---|---|---|
| `records.csv` | はい | 史料群・シリーズ・ファイル・アイテムを 1 行ずつ。[CSV の列](../data/columns/) |
| `site.yml` | いいえ | 名前・言語・テーマ・追加の役割。[サイトの設定](../configuration/) |
| `about.md` | いいえ | About ページの本文。[表示・About・お知らせのページ](../display/) |
| `news.md` | いいえ | お知らせ。最新の 3 件がトップページに出ます。[表示・About・お知らせのページ](../display/) |
| `display.yml` | いいえ | 表示する項目・ヘッダーのメニュー・フッターのリンク・色。[表示・About・お知らせのページ](../display/) |
| `agents.csv`、`subjects.csv`、`files.csv` | いいえ | 人物・主題・ファイルの詳細。[CSV の列](../data/columns/) |
| `images/` | いいえ | `image` 列に書く画像ファイル。[画像](../data/images/) |

## 自分のパソコンで動かす（任意）

Node.js 22 以上と npm が必要です。

```
npm ci
npm run build:site
```

`npm run build:site` は `site/`（`SITE_DIR` で変更できます）を読み、サイトを `apps/public/dist`（`OUT_DIR` で変更できます）に書き出します。ビルドせずに CSV だけ検査するには、`node scripts/build-from-csv.mjs site --check` を実行します。

できたサイトを見るには、フォルダを配信して `http://localhost:8000/` を開きます。

```
python3 -m http.server 8000 --directory apps/public/dist
```

「データ」のページ（`/data/`）に、書き出しの形式（EAD3、MARCXML、MODS、METS、JSON、RiC-O）ごとの例へのリンクがあります。EAD3、MARCXML、RiC-O（ファイルのある資料群は MODS と METS も）は、各記述のページの下からも取得できます。`samples/fixture` の見本は多くの項目が埋まっているので、どの項目がどこに入るかを確かめるのに向いています。

```
SITE_DIR=samples/fixture npm run build:site
```

各列がどの項目になるかは、[標準との対応表](../data/crosswalk/)にあります。

Cloudflare が必要なのは別の[編集アプリ](../editor/)だけで、この手順には要りません。
