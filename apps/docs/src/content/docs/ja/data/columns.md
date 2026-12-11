---
title: CSV の列
description: records.csv と、任意の agents.csv・subjects.csv・files.csv の列、および検査のメッセージの説明です。
---

`records.csv` には見出しの行があります。1 行が 1 件の記述です。**行の順番が、同じ親の下での並び順になります。** 列は、編集アプリで編集できる項目をすべて含みます。編集アプリを経由しても項目が失われません。

列として必要なのは `id` と `title` だけです。どの行にも `level` が必要です。`admin_history` から `longitude` までの列は任意です。セルが空なら、ページには何も出ません。1 つのセルに複数の値を入れるときは `;` で区切ります。

## records.csv

| 列 | 内容 |
|---|---|
| `id` | **必須。** 行の一意な ID。請求番号があればそれを使い、なければ重ならない文字列を付けます。文字列のまま保ってください（[Excel](../excel/)を参照）。 |
| `parent_id` | 親の行の `id`。最上位は空にします。 |
| `level` | **全行で必須。** `fonds`、`collection`、`subfonds`、`series`、`subseries`、`file`、`item` のいずれか。 |
| `identifier` | 閲覧者に見せる整理番号。 |
| `title` | **必須。** 題名。 |
| `date` | 表示する日付。自由な文字列です（`1952-1965`、`昭和27年`）。 |
| `date_begin`、`date_end` | 並べ替え用の ISO 8601 形式の日付（`YYYY`、`YYYY-MM`、`YYYY-MM-DD`）。両方が空で、`date` 自体が ISO の日付や期間（`1950`、`1950-04/1951`）なら、そこから取ります。`明治〜大正` のような自由な文字列はそのままです。 |
| `extent` | 数量・形態。 |
| `creator_note` | 作成者についての注記（行政上・伝記上の沿革）。 |
| `scope_content` | 範囲と内容。 |
| `arrangement` | 整理の方式。 |
| `access_conditions` | 利用条件。 |
| `reproduction_conditions` | 複製条件。 |
| `custodial_history` | 保管の履歴。 |
| `notes` | 注記。 |
| `admin_history` | 作成者の行政上・伝記上の沿革（ISAD(G) 3.2.2）。 |
| `acquisition_source` | 受入れ・移管の直接の出所（3.2.4）。 |
| `appraisal` | 評価選別・廃棄・保存期間の計画（3.3.2）。 |
| `accruals` | 追加受入れ（3.3.3）。 |
| `language` | 資料の言語。ISO 639 のコード（2 文字または 3 文字。`ja`、`jpn`、`en` など）を `;` で区切って書きます。ほかの文字列は誤りになります。その場合は `language_note` に書いてください。 |
| `language_note` | 言語・文字についての注記（3.4.3）。 |
| `physical_characteristics` | 形態上の特徴と技術的な条件（3.4.4）。 |
| `finding_aids` | 検索手段（3.4.5）。 |
| `originals_location` | 原本の所在（3.5.1）。 |
| `copies_location` | 複製の所在（3.5.2）。 |
| `related_materials` | 関連する記述単位（3.5.3）。 |
| `publication_note` | 刊行物についての注記（3.5.4）。 |
| `archivist_note` | アーキビストの注記（3.7.1）。 |
| `rules_conventions` | 使った規則・慣行（3.7.2）。 |
| `description_dates` | 記述を作成した日付（3.7.3）。 |
| `place` | 地名。場所の検索項目として表示します。 |
| `latitude`、`longitude` | 十進法の度（緯度は -90 から 90、経度は -180 から 180）。両方を書くか、両方とも空にします。 |
| `creator`、`subject`、`source` | 組み込みの人物・団体の列。名前（または `agents.csv` の id）を `;` で区切って並べます。 |
| そのほかの役割の列 | たとえば `photographer`、`donor`。`site.yml` の `roles:` で宣言する必要があります（[サイトの設定](../../configuration/)）。宣言のない列は誤りとして扱います。打ち間違いが新しい役割として通らないようにするためです。 |
| `subjects` | 主題の語（または `subjects.csv` の id）を `;` で区切って並べます。 |
| `image`、`iiif_info`、`iiif_manifest` | 画像。[画像](../images/)を参照してください。 |
| `published` | 空、`1`、`true`、`yes`、`公開` は公開。`0`、`false`、`no`、`非公開` は非公開。その記述と、すべての上位の記述が公開のときだけ表示されます。人物・主題は、公開の記述に結びついているときだけ出ます。 |

## agents.csv（任意）

列は `id`、`name`、`kind`（`person`、`corporate`、`family`）、`dates`、`description`、`authority_uri`、`sort_name` です。`sort_name` は任意で、人物の索引の並べ替えに使う読み（かなで書くなど）です。なければ名前そのものを使います。`records.csv` のセルは、ここの `id`、なければ名前で人物・団体を指します。載っていない名前は、`site.yml` の `agent_kind`（既定は `person`）の種類で作られます。

## subjects.csv（任意）

列は `id`、`term`、`scheme`、`authority_uri`、`sort_name` です。`sort_name` は任意で、`agents.csv` と同じく、件名の索引の並べ替えに使う読みです。`subjects` 列から `id` か語で指します。

## files.csv（任意）

列は `record_id`、`image`、`iiif_info`、`iiif_manifest`、`title`、`url` です。1 件の記述に複数のファイルがある、ファイルに題名を付けたい、ローカルのファイルと外部のリンクの両方がある、というときに使います。1 行が、`record_id` の記述の 1 ファイルです。

## 検査のメッセージ

ビルドは問題をすべてまとめて出します。どれも、ファイル・表計算ソフト上の行（見出しが 1 行目）・列を示します。

誤り（ビルドが止まります）: 未知の列や重複した列、必須の列がない、`id` が空、`id` の重複、どの行にも一致しない `parent_id`、親のループ、未知または空の `level`、`title` が空、ISO でない日付、終了が開始より前、`published` の値の誤り、`images/` の外や絶対パスの画像、http でない IIIF の URL、存在しないローカルの画像ファイル。

警告（ビルドは続きます）: `1.23E+05` のようになった id・親 id・整理番号（Excel が書き換えたもの）、Excel が書き換えた日付（`1926/4/1` は `1926-04-01` として読みます）、日付の列にある 5 桁の数字（Excel の日付のシリアル値。ヒント付きの誤りにもなります）。同じものかもしれない人物・団体や主題（`Smith, John` と `Smith John`、`議会` と `議會` など。全角と半角、大文字と小文字、空白、句読点、旧字体の違いは無視して比べます）。`dates` が違う人物・団体と、`scheme` が違う主題は、別のものとして扱います。統合はしません。同じものなら CSV を直してください。先頭の 0 が消えた場合（`001` が `1`）は検出できません。[Excel](../excel/)を参照してください。

## 記述の URL

ページには番号が付きます（`/records/<n>/`）。一度付いた `id` の番号は、ビルドの作業フォルダが残っている限り、次回以降も変わりません。まだ使われていない正の整数の `id` は、その数がそのまま番号になります。

## 元の CSV のダウンロード

サイトの Data ページ（`/data/`）で、各 CSV の公開分をダウンロードできます。Excel で文字化けしないよう、BOM 付きの UTF-8 です。非公開の行は含まれません。

## 標準との対応表

これらの列と ISAD(G) などの標準との対応は、別のページで説明します。[標準との対応表](../crosswalk/)。AtoM の CSV の列名のうち、別名として読めるものも、そこに載せています。
