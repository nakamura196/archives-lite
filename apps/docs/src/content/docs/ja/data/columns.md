---
title: CSV の列
description: records.csv と、任意の agents.csv・subjects.csv・files.csv の列、および検査のメッセージの説明です。
---

`records.csv` には見出しの行があります。1 行が 1 件の記述です。**行の順番が、同じ親の下での並び順になります。** 列は、編集アプリで編集できる項目をすべて含みます。編集アプリを経由しても項目が失われません。

列として必要なのは `id` と `title` だけです。どの行にも `level` が必要です。`admin_history` から `longitude` までの列は任意です。ISAD(G) に番号のない注記の列と、容器の列も、`description_dates` の後に並べていて、任意です。セルが空なら、ページには何も出ません。1 つのセルに複数の値を入れるときは `;` で区切ります。

## records.csv

| 列 | 内容 |
|---|---|
| `id` | **必須。** 行の一意な ID。請求番号があればそれを使い、なければ重ならない文字列を付けます。文字列のまま保ってください（[Excel](../excel/)を参照）。 |
| `parent_id` | 親の行の `id`。最上位は空にします。 |
| `level` | **全行で必須。** `fonds`、`collection`、`subfonds`、`series`、`subseries`、`file`、`item` のいずれか。 |
| `identifier` | 閲覧者に見せる整理番号。 |
| `title` | **必須。** 題名。 |
| `date` | 表示する日付。自由な文字列です（`1952-1965`、`昭和27年`）。 |
| `date_begin`、`date_end` | 並べ替え用の ISO 8601 形式の日付（`YYYY`、`YYYY-MM`、`YYYY-MM-DD`）。両方が空で、`date` 自体が ISO の日付や期間（`1950`、`1950-04/1951`）なら、そこから取ります。`明治〜大正` のような自由な文字列はそのままです。日付が複数あるときは、両方の列を `;` で区切ります。n 番目の始まりと n 番目の終わりが組になります（`1900;1950` と `1910;` なら 1900〜1910 年と 1950 年）。画面には `date` をそのまま出します。並べ替えと年の絞り込みは全体の範囲（最も早い始まりから最も遅い終わりまで）を使い、EAD には範囲ごとに `unitdate` を書きます。 |
| `extent` | 数量・形態。複数あるときは `;` で区切ります（`3 箱; 写真 120 枚`）。画面には書いたとおりに出し、EAD には 1 つずつ `physdesc` を書きます。 |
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
| `abstract` | 資料の短い要旨（EAD の `abstract`）。 |
| `dimensions` | 寸法。文字で書きます（`30 × 20 cm`）。 |
| `physical_facet` | 材質・技法・色など（`紙本墨書`）。 |
| `material_specifics` | 資料の種類ごとの特記事項。たとえば地図の縮尺です（EAD の `materialspec`）。 |
| `legal_status` | 資料の法的な地位（EAD の `legalstatus`）。 |
| `preferred_citation` | 引用するときの書き方（EAD の `prefercite`）。 |
| `separated_material` | この記述から分けた資料と、その今の所在（EAD の `separatedmaterial`）。 |
| `file_plan` | 作成者がファイルを整理した体系（EAD の `fileplan`）。 |
| `bibliography` | 参考文献。1 行に 1 件を書きます（セルの中で改行します。Excel なら Alt+Enter）。一覧として表示し、EAD3 では `bibliography` の中に 1 行ごとに `bibref` として書きます。下の「参考文献と索引」を見てください。 |
| `index` | 索引。1 行に 1 項目を `見出し \| 参照先` の形で書きます。一覧として表示し、EAD3 では `index` の中に 1 行ごとに `indexentry` として書きます。下を見てください。 |
| `container` | 資料が入っている容器。文字で書きます（`Box 3`、`Box 3, Folder 12`、`箱3`）。箱の中のフォルダは、カンマの後に書きます。複数の容器に分かれているときは `;` で区切ります（`Box 3; Box 4`）。**公開します。** 記述のページと検索に出ます。資料群の記述を容器ごとに並べた一覧も作ります（下を参照）。 |
| `container_barcode` | 容器のバーコード。`container` と同じ順に `;` で区切ります。**内部の情報です。** 下を参照してください。 |
| `location` | 資料の保管場所（書架、部屋など）。**内部の情報です。** 下を参照してください。 |
| `place` | 地名。場所の検索項目として表示します。 |
| `latitude`、`longitude` | 十進法の度（緯度は -90 から 90、経度は -180 から 180）。両方を書くか、両方とも空にします。 |
| `creator`、`subject`、`source` | 組み込みの人物・団体の列。名前（または `agents.csv` の id）を `;` で区切って並べます。 |
| そのほかの役割の列 | たとえば `photographer`、`donor`。`site.yml` の `roles:` で宣言する必要があります（[サイトの設定](../../configuration/)）。宣言のない列は誤りとして扱います。打ち間違いが新しい役割として通らないようにするためです。 |
| `subjects` | 主題の語（または `subjects.csv` の id）を `;` で区切って並べます。 |
| `image`、`iiif_info`、`iiif_manifest` | 画像。[画像](../images/)を参照してください。 |
| `published` | 空、`1`、`true`、`yes`、`公開` は公開。`0`、`false`、`no`、`非公開` は非公開。その記述と、すべての上位の記述が公開のときだけ表示されます。人物・主題は、公開の記述に結びついているときだけ出ます。 |

### 容器、保管場所、内部の列

`container` は公開します。`location` と `container_barcode` は、多くの機関で内部の情報です（資料のありかや、箱の識別が分かるためです）。そのため、**`site.yml` に `publish_locations: yes` を書かないかぎり、ビルドは公開するどの出力からも外します。** 外した値の数は、検査の警告に出ます。外すのは、`export.json`、Data ページで配る `records.csv` の写し、検索の索引、`/json/<id>.json`、EAD3、MARCXML、RiC-O です。`publish_locations: yes` にすると、どれにも出ます。EAD3 では、`location` は `physloc`、バーコードは容器の `containerid` になります（[サイトの設定](../../configuration/)を参照）。

`container` のある記述を 1 件でも持つ資料群には、`/collections/<id>/containers/` という頁も作ります。その資料群の記述を、容器ごとに数字の順（`Box 2` が `Box 10` より前）に並べた一覧です。複数の容器に入っている記述は、それぞれの容器に出ます。この頁はビルドのファイルが 1 つ増えます（末端の記述に頁を作るかどうかを決めるファイル数の見積りにも入れています）。

棚と空き容量（任意の `locations.csv` と `container_sizes.csv`、職員専用の報告）は、[棚と棚の報告](../locations/)で説明します。

EAD3 では、容器 1 つにつき `container` を 1 つ書きます。`Box 3, Folder 12` は 2 つになります。`Box 3`、`Folder 12`、`Reel 4`、`Volume 2` のように、よくある英語の語と数で始まるときは、その語を小文字にして `localtype` に入れます。`箱3` のようなほかの書き方は、`localtype` なしで書きます。

### ISAD(G) に番号のない注記

`abstract`、`dimensions`、`physical_facet`、`material_specifics`、`legal_status`、`preferred_citation`、`separated_material`、`file_plan` は、ArchivesSpace と EAD3 にある注記の種類で、ISAD(G) には番号がないものです。文字だけを入れます。

### 参考文献と索引

次の 2 つの注記は、1 つのセルに複数の項目を、**1 行に 1 項目**で書きます。表計算ソフトでは、セルの中で改行します（Excel は Alt+Enter、Google スプレッドシートは Ctrl+Enter）。CSV ファイルでは、セルが引用符で囲まれ、中に改行があります。空の行は無視します。

- `bibliography`: 1 行に 1 件の文献を、自由な文章で書きます。
- `index`: 1 行に 1 項目を `見出し | 参照先` と書きます。見出しは人名・件名・題名などです。参照先は、見つけるための場所です（`Box 3`、`p. 12`、`第3冊`）。参照先が複数あるときは、ほかの複数値のセルと同じく `;` で区切ります（`山田 太郎 | 第1箱; 第2箱`）。`|` のない行は、参照先のない見出しです。行は最後の `|` で分けます。見出しや参照先に `|` を含めるときは `\|` と書きます。`|` から始まる行は見出しがないので誤りです。

```
bibliography
  『架空町史』架空町、1980 年。
  Smith, J. Letters of a town. 1999.
index
  山田 太郎 | 第1箱; 第2箱
  架空町役場 | 第3箱
  水害
```

記録のページには、どちらも一覧として出ます（索引は見出しの横に参照先が付きます）。検索、目録（finding aid）、EAD3 のファイルにも入ります。ArchivesSpace の表には入りません（[対応表](../crosswalk/)を見てください）。索引の項目から記録へのリンクは作りません。参照先は文字です。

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
