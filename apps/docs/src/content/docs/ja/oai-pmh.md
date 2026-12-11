---
title: ハーベスト（OAI-PMH）
description: アグリゲータなどが OAI-PMH でサイトを読み取る方法と、静的ホスティングだけで動く範囲、任意の Worker について説明します。
---

OAI-PMH は、アグリゲータなどのツールが、リポジトリから記述を集める（ハーベストする）ための取り決めです。%%PRODUCT%% は、ハーベスターが求めうる応答のすべてを、サイトを作るときにファイルとして書き出します。データベースやサーバのプログラムは使いません。

## 静的ホスティングの限界

ハーベスターは、`/oai?verb=ListRecords&metadataPrefix=oai_dc` のようなアドレスを呼びます。静的ホストは、パスでファイルを返し、`?` より後ろを無視します。そのため、静的ホストだけでは、**ハーベスターに答えられません**。`?verb=Identify` と `?verb=ListRecords` に同じものが返ってしまうからです。

要求を正しいファイルに結びつける仕組みが、別に要ります。方法は 2 つです。

| 方法 | 必要なもの | ハーベスターに渡す基本 URL |
|---|---|---|
| サイトの手前に置く小さな Worker（`apps/oai-worker`、Cloudflare Workers） | Cloudflare の無料アカウント。GitHub Pages の手前でも使えます。 | Worker のアドレス |
| 自分で設定できるサーバでの書き換え規則（Apache または nginx） | 設定を編集できるレンタルサーバ | `https://<サイトのアドレス>/oai` |

どちらもないときは、プロトコルとしてはハーベストできません。ファイルは残っているので、スクリプトで読むことはできます（`/oai/oai_dc/records/all/1.xml`、続きは各ファイルに書かれた次のページ）。

## 書き出されるもの

ビルドは、`/oai/` の下にファイルを書き出します。既定で有効です。

- メタデータの形式は、`oai_dc`（ダブリンコア）と `oai_ead3`（EAD3）です。EAD3 の接頭辞は `oai_ead` ではなく `oai_ead3` です。ArchivesSpace の `oai_ead` は EAD 2002 で、2002 年版を期待するハーベスターが、気づかないまま失敗するのを防ぐためです。
- セットは、コレクションごとに 1 つ（`c<コレクションの id>`）と、リポジトリ全体です。
- 識別子は `oai:<ホスト名>:<記述の id>` です。
- どの記述の日付スタンプも、ビルドした日です。`from` と `until` は日の単位で働きます。再ビルドのたびに、差分のハーベストでも、すべてを取り直します。
- 削除された記述は報告しません。
- `oai_dc` は 1 ページ 100 件、`oai_ead3` は 1 ページに 1 コレクションです。
- ダブリンコアに対応する場所のない ISAD(G) の項目は、変換されません。

Worker が答えるのは、`Identify`、`ListMetadataFormats`、`ListSets`、`ListRecords`、`ListIdentifiers` です（`set`、`from`、`until`、再開トークンを含みます）。`GetRecord` は、`OAI_RECORDS=1` でビルドしたときだけ動きます。そうでないときは、HTTP 501 と短い理由を返します。`ListRecords` を使うハーベスターには、影響しません。

## ビルドの環境変数

| 変数 | 既定値 | 内容 |
|---|---|---|
| `OAI` | `on` | `off` にすると、OAI のファイルを書き出しません。 |
| `OAI_BASE_URL` | `<サイトのアドレス>/oai` | `Identify` が知らせる基本 URL。Worker を使うときは、Worker のアドレスにします。 |
| `OAI_ADMIN_EMAIL` | `webmaster@<ホスト名>` | `Identify` に必要な連絡先のメールアドレス。実際のものを設定してください。未設定だと、ビルドが警告します。 |
| `OAI_REPOSITORY_ID` | ホスト名 | 識別子の中のリポジトリの部分。 |
| `OAI_EAD_PREFIX` | `oai_ead3` | EAD3 の形式の名前。`oai_ead` にすると、EAD3 を ArchivesSpace の名前で公開します。ふつうは勧めません。 |
| `OAI_RECORDS` | なし | `1` にすると、`GetRecord` 用に、記述ごとのファイルも書き出します。記述の数だけファイルが増えます。 |
| `OAI_PAGE_SIZE` | `100` | `oai_dc` の 1 ページの記述数。 |
| `OAI_ID_PAGE_SIZE` | `500` | 1 ページの識別子の数。 |
| `OAI_EAD_PAGE_SIZE` | `1` | `oai_ead3` の 1 ページのコレクション数。 |

## Worker を設定する

1. `OAI_BASE_URL` に Worker のアドレスを、`OAI_ADMIN_EMAIL` に連絡先を設定して、サイトをビルドします。いつものとおり公開します。
2. `apps/oai-worker/wrangler.jsonc` の `STATIC_BASE` に、`oai` フォルダの場所（たとえば `https://<owner>.github.io/<repo>/oai`）を書きます。`OAI_RECORDS=1` でビルドしたときだけ、`RECORDS` を `1` にします。
3. `apps/oai-worker` で `wrangler deploy` を実行します。KV やデータベース、有料プランは要りません。
4. ハーベスターに、Worker のアドレスを基本 URL として渡します。

## Cloudflare で公開しているサイト

Cloudflare で公開するサイトには、20,000 ファイルの上限があります（[サイトの設定](../configuration/)を参照）。OAI のファイルも数に入ります。小さなサイトなら標準の分は小さいのですが、`OAI_RECORDS=1` は記述ごとにファイルを足します。上限に近いときは、`OAI=off` にするか、静的ホスティングを使ってください。

## まだ確かめていないこと

実際のハーベスターで、このサイトを読ませたことはありません。Worker は、疑似のファイルでテストしましたが、デプロイはしていません。Apache と nginx の書き換え規則は、動いているサーバで試していないので、この文書には載せていません。リポジトリの `docs/notes/oai-pmh.md` に、下書きがあります。
