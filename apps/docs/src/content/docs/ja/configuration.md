---
title: サイトの設定
description: 公開サイトの名前・アドレス・ベースパス・オプションを指定する環境変数と、検索エンジン向けの出力を説明します。
---

## site.yml

`site/site.yml` は、CSV から作るサイトの設定です。どのキーも任意です。未知のキーは誤りになります。打ち間違いが黙って無視されないためです。読めるのは、単純な `key: value` の行、`#` のコメント、1 段の字下げの一覧またはマップだけです。

```yaml
name: "Example Archive"        # ヘッダーとページの題名に出る
agency: "Example Library"      # 所蔵機関（全コレクションの所蔵者、IIIF の提供者）
repository_code: EXL           # その機関の短いコード
language: ja                   # en または ja（既定は ja）
theme: ldas                    # ldas または aspace
agent_kind: corporate          # agents.csv にない人物・団体の種類: person、corporate、family
publish_locations: no          # yes: 内部の列 location と container_barcode も公開する（既定は no）
search_variants: 髙高 嶋島       # 検索で同じ字として扱う組を足す。異体字、検索で使う字の順
hero_image: images/top.jpg      # トップページの検索欄の後ろの写真（site.yml と同じフォルダのファイル）
hero_credit: "写真：○○、CC BY 4.0"   # hero_image には必須。写真の上に出る
hero_credit_url: https://example.org/photo   # 任意：表示のリンク先
roles:                         # records.csv の追加の役割の列と、その表示名
  photographer: "Photographer / 撮影者"
```

`search_variants` は、検索の旧字・異体字の表に組を足します（[検索](../search/)を参照）。1 組は 2 字で、異体字を先に、検索で使う字を後に書きます。`髙高` と書くと、高橋で探しても髙橋が見つかり、逆も同じです。組み込みの表がわざと外している字（髙・嶋・冨など）を、目録が使っているときに足してください。表に既にある字の組を書くと、組み込みの組を置き換えます。

`hero_image` は、トップページの検索欄の後ろに写真を敷きます。`site.yml` と同じフォルダにある `.jpg`・`.jpeg`・`.png`・`.webp` のファイルを書きます（`images/top.jpg` のような下のフォルダは可、ウェブのアドレスは不可）。ビルドが `hero.jpg`（または `.png`・`.webp`）としてサイトに写します。写真の上には暗い膜を重ねるので、どの写真でも白い題名と件数が読めます。`hero_credit` は必須で、写真の右下に出ます。撮影者とライセンスなど、その写真の利用条件が求める表示を書いてください。`hero_credit_url` を書くと、表示がリンクになります（ふつうは写真の出典の頁）。公開してよい写真（自分で撮ったもの、クリエイティブ・コモンズのものなど）を、幅 1,600 px・300 KB 以下くらいにして使ってください。500 KB を超えるとビルドが警告します。`hero_image` を書かなければ、トップページは今までどおりの無地の帯です。

`publish_locations` は、`records.csv` の `location` 列と `container_barcode` 列の扱いを決めます。`no`（既定）のときは、読み込みはしますが、ビルドが公開するどの出力からも外します。データファイル、Data ページで配る `records.csv` の写し、検索、JSON、EAD3・MARCXML・RiC-O です。`container` 列は、いつでも公開します。[CSV の列](../data/columns/)を参照してください。`locations.csv` と `container_sizes.csv` は、どちらの設定でも公開しません。`yes` のときは、使われている棚の名称（`label`）が容器別一覧に出ます。[棚と棚の報告](../data/locations/)を参照してください。

`roles` は、組み込みの `creator`、`subject`、`source` 以外の役割の列を宣言します。値は表示名で、英語と日本語を ` / ` で区切るか、日本語だけを書きます。単純な一覧（`- photographer`）でも書けます。`base` と `url` もありますが、GitHub Pages ではワークフローがアドレスを設定します。

`npm run build:site` を実行すると、名前・所蔵機関・テーマは下の環境変数になります（自分で設定してあればそちらが優先です）。

## ビルドの設定（環境変数）

公開サイトは `npm run build -w apps/public` で作ります。次の環境変数で結果を変えられます。どれも必須ではありません。

| 変数 | 既定値 | 意味 |
| --- | --- | --- |
| `EXPORT_FILE` | `data/export.json` | ビルドが読むデータファイル。作業フォルダからの相対パスです。 |
| `PUBLIC_SITE_NAME` | サンプルサイトの名前 | サイトの名前。ヘッダーとページの題名に出ます。 |
| `PUBLIC_AGENCY_NAME` | サンプルの機関名 | 所蔵機関の名前。構造化データや IIIF マニフェストなどに使われます。 |
| `PUBLIC_SITE_URL` | サンプルサイトのアドレス | サブパスを含まないサイトのアドレス。正規 URL（canonical）、サイトマップ、`robots.txt`、IIIF と RiC-O の識別子、引用欄に使われます。実際のサイトでは必ず指定してください。 |
| `BASE_PATH` | `/` | GitHub Pages のプロジェクトサイトのような、サブパスで公開するときの接頭辞。[GitHub Pages](/ja/deploy/github-pages/) を見てください。 |
| `PUBLIC_THEME` | `aspace` | サイトの見た目。`ldas`、または `aspace`（ArchivesSpace 4 の公開画面に近いもの）。 |
| `HOSTING` | `cloudflare` | `cloudflare` は、Workers Assets の上限（20,000 ファイル）に収まるように作ります。1 ファイルの上限（25 MiB）を超えるファイルがあれば、最後に警告します。`static`（普通の Web サーバ）には、どちらの上限もありません。ほかの値だとビルドが止まります。 |
| `LEAF_PAGES` | `auto` | いちばん下の階層の記述に、専用のページを作るか。`on` / `off` で固定できます。`auto` は、見積もったファイル数が `HOSTING` の上限に収まれば、すべての記述にページを作ります。収まらなければ、いちばん下の階層の記述は、親のページの `#r<id>` の位置に表示されます。 |
| `RICO` | `auto` | 資料群ごとの `/rico/<id>.ttl` に加えて、公開している記述と人物・団体ごとの RiC-O ファイル（`/rico/recordResource/<id>.ttl`、`/rico/agent/<id>.ttl`）も作るか。`records` / `collections` で固定できます。`auto` は、末端の記述のページと EAC-CPF を決めたあとの見積もりが `HOSTING` の上限に収まれば `records` にします。`HOSTING=static` ではいつも `records` です。 |
| `OUT_DIR` | `./dist` | 完成したサイトを書き出す場所。 |

## 検索エンジンと共有

どのページにも、固有の題名、説明、正規 URL（canonical）、Open Graph と Twitter カードのタグ、ファビコン（`favicon.svg`、`favicon-32.png`、`apple-touch-icon.png`）が付きます。ページに固有の画像がないときは、既定の共有用画像（`og-default.png`、1200 x 630）を使います。

- **サイトマップ:** `/sitemap.xml` は、`/sitemap-<n>.xml` の索引です。各ファイルには最大 50,000 件の URL が入ります。載るのは、記述・人物・件名・4 つのトップの一覧の、それぞれ最初のページだけです。検索ページ、404 ページ、並べ替えた資料群の一覧には `noindex` が付きます。
- **robots.txt:** 検索ページを除いてすべて許可し、サイトマップの場所を示します。サブパスで公開する場合は効きません。
- **構造化データ（JSON-LD）:** 記述のページには、`Collection`（全宗の場合）または `ArchiveComponent` として、名前・識別子・日付・親・所蔵機関・URL と、パンくずリストが入ります。人物と件名のページには、パンくずリストが入ります。非公開の記述は含まれません。

確かめていないこと: スマートフォンやタブレットの幅で、実際のブラウザでどう見えるか（レイアウトの修正は、マークアップを読んで行ったものです）。構造化データと共有カードの、Google や Facebook の検証ツールでの確認。

## 検索

[検索と閲覧](/ja/search/) を見てください。「國」で「国」が見つかり、逆も同じです。

## 予定: YAML ファイル

YAML の設定ファイルは、まだありません。以下は、含める可能性のある項目の案で、仕様ではありません。現在は、上の環境変数がその役目をしています。

```yaml
title: Example Archive
language: ja        # en または ja
data: records.csv   # ファイルのパス、または公開した Google スプレッドシートの CSV の URL
base: /my-repo      # <owner>.github.io/<repo>/ で必要。独自ドメインなら空
```
