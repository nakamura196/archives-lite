---
title: 標準との対応表
description: records.csv の列と ISAD(G)・EAD3・ArchivesSpace・AtoM との対応、ArchivesSpace の一括取り込み用ファイルの作り方を説明します。
---

ISAD(G) の 26 の要素には、すべて `records.csv` の列があります。同じ列が、サイトの EAD3 ファイルにも書き出されます。このページでは、各列がどこに入るかと、ArchivesSpace や AtoM にデータを移す方法を説明します。

セルが空なら、その項目は出しません。記述のページには何も表示されず、EAD3 にも書かれません。

## ISAD(G) と列

| ISAD(G) の要素 | 列 | EAD3 | AtoM の CSV の列 |
|---|---|---|---|
| 3.1.1 参照コード | `identifier`（`id` は行の鍵にすぎません） | `unitid` | `identifier` |
| 3.1.2 タイトル | `title` | `unittitle` | `title` |
| 3.1.3 日付 | `date`、`date_begin`、`date_end` | `unitdate` | `eventDates`、`eventStartDates`、`eventEndDates` |
| 3.1.4 記述階層 | `level` | `@level` | `levelOfDescription` |
| 3.1.5 数量と媒体 | `extent` | `physdesc` | `extentAndMedium` |
| 3.2.1 作成者名 | `creator`（人物・団体）、`creator_note` | `origination` | `eventActors` |
| 3.2.2 行政上・伝記上の沿革 | `admin_history` | `bioghist` | 読み込まない |
| 3.2.3 保管の履歴 | `custodial_history` | `custodhist` | `archivalHistory` |
| 3.2.4 受入れ・移管の直接の出所 | `acquisition_source`、人物・団体の役割 `source` | `acqinfo` | `acquisition` |
| 3.3.1 範囲と内容 | `scope_content` | `scopecontent` | `scopeAndContent` |
| 3.3.2 評価選別・廃棄・保存期間 | `appraisal` | `appraisal` | `appraisal` |
| 3.3.3 追加受入れ | `accruals` | `accruals` | `accruals` |
| 3.3.4 整理の方式 | `arrangement` | `arrangement` | `arrangement` |
| 3.4.1 利用条件 | `access_conditions` | `accessrestrict` | `accessConditions` |
| 3.4.2 複製条件 | `reproduction_conditions` | `userestrict` | `reproductionConditions` |
| 3.4.3 言語・文字 | `language`、`language_note` | `langmaterial` | `language`、`languageNote` |
| 3.4.4 形態上の特徴 | `physical_characteristics` | `phystech` | `physicalCharacteristics` |
| 3.4.5 検索手段 | `finding_aids` | `otherfindaid` | `findingAids` |
| 3.5.1 原本の所在 | `originals_location` | `originalsloc` | `locationOfOriginals` |
| 3.5.2 複製の所在 | `copies_location` | `altformavail` | `locationOfCopies` |
| 3.5.3 関連する記述単位 | `related_materials` | `relatedmaterial` | `relatedUnitsOfDescription` |
| 3.5.4 刊行物についての注記 | `publication_note` | `bibliography` | `publicationNote` |
| 3.6.1 注記 | `notes` | `odd` | `generalNote` |
| 3.7.1 アーキビストの注記 | `archivist_note` | `processinfo` | `archivistNote`（と `sources`） |
| 3.7.2 規則・慣行 | `rules_conventions` | `conventiondeclaration`（最上位）、`processinfo`（下位） | `rules` |
| 3.7.3 記述の日付 | `description_dates` | `maintenanceevent`（最上位）、`processinfo`（下位） | `revisionHistory` |

そのほかの列です。

| 列 | EAD3 | AtoM の CSV の列 |
|---|---|---|
| `subjects` | `controlaccess/subject` | `subjectAccessPoints` |
| 人物・団体の役割 `subject` | `controlaccess/persname` など | `nameAccessPoints` |
| `place`、`latitude`、`longitude` | `controlaccess/geogname`（座標は WGS84 で付きます） | `placeAccessPoints`（座標は読み込まない） |
| `published` | 公開の行だけを書き出します | `publicationStatus` |
| `container`（複数は `;`） | `did/container`（`Box 3`、`Folder 12` などは `localtype` が付きます） | `physicalObjectName` |
| `container_barcode` | その容器の `containerid`（`publish_locations` のときだけ） | 読み込まない |
| `location` | `did/physloc`（`publish_locations` のときだけ） | `physicalObjectLocation` |

ISAD(G) に番号のない注記です（文字だけです。右は対応する ArchivesSpace の注記の種類）。

| 列 | EAD3 | ArchivesSpace |
|---|---|---|
| `abstract` | `did/abstract` | Abstract |
| `dimensions` | `did/physdesc`（`localtype="dimensions"`） | Dimensions |
| `physical_facet` | `did/physdesc`（`localtype="physfacet"`） | Physical Facet |
| `material_specifics` | `did/materialspec` | Material Specific Details |
| `legal_status` | `legalstatus` | Legal Status |
| `preferred_citation` | `prefercite` | Preferred Citation |
| `separated_material` | `separatedmaterial` | Separated Materials |
| `file_plan` | `fileplan` | File Plan |
| `bibliography` | `bibliography`（1 行ごとに `bibref`） | Bibliography（下を見てください） |
| `index` | `index`（1 行ごとに `indexentry`） | Index（表には入りません） |

EAD3 の `physfacet` と `dimensions` は、構造をもつ形態の記述（`physdescstructured`）の中にしかありません。そこには数量と単位が必要で、文字だけでは入れられません。そのため、どちらも `localtype` を付けた `physdesc` として書きます。

1 行に 1 項目を書く 2 つの注記、`bibliography` と `index`（[列](../columns/)を見てください）は、`<bibliography><bibref>` と `<index><indexentry><name><part>見出し</part></name><ref>参照先</ref></indexentry>` として書きます。見出しは `name` 要素に入れます（EAD3 は見出しの種類を問いません）。参照先が複数あるときは、`ref` を `ptrgrp` にまとめます。`publication_note` は、これとは別の、段落だけの `<bibliography>` のままです。ArchivesSpace の表では、参考文献は `publication_note` がすでに使っている `n_bibliography` 列に入ります（取り込み側はこの種類の注記を受け付けます）。v4.2.1 のテンプレートには索引の列がないので、索引は書かず、該当した行の数をビルドが表示します。

## EAD3

サイトは、コレクションごとに EAD3 を書き出します。ファイルは EAD3 のスキーマで検証を通っています。言語のコードは、EAD3 が求める 3 文字の形で書かれます（下の「言語コード」を参照）。

## EAD 2002

`/ead2002/<id>.xml` は、同じ目録を EAD 2002（名前空間 `urn:isbn:1-931666-22-9`）で資料群ごとに書き出したものです。ArchivesSpace・AtoM・古いツールの多くが読むのはこの形式です。EAD3 の名前の置き換えではなく、EAD 2002 の要素で書いています。`control` ではなく `eadheader`、`physdesc/extent`、`type` 付きの `container`（`Box 3` は type が `Box`、本文が `3`。同じ容器の段は `parent` で結びます）、`xlink:href` 付きの `dao`、`accessrestrict` の中の `legalstatus` です。`eadid` には資料群の識別子を書きます。ファイルは米国議会図書館のスキーマ（`ead.xsd`）で検証を通っており、見本のファイルは ArchivesSpace 4.2.1 に読み込めます。同じ資料群をもう一度読み込むと、更新にはならず、拒否されます。

EAD 2002 に対応する要素がないものは、次のように書きます。

| 列 | EAD 2002 での書き方 |
|---|---|
| `container_barcode`（`publish_locations` のときだけ） | 容器の `label="mixed_materials [バーコード]"`（ArchivesSpace がバーコードとして読む形） |
| `latitude`・`longitude` | `geogname` の `normal="geo:緯度,経度"`（geo URI）。場所の名前は本文のまま |
| `rules_conventions`・`description_dates` | 最上位は `profiledesc/descrules` と `creation`。下位は `processinfo type="rules"` と `type="description_dates"` |
| `creator` とそのほかの人物・団体 | 全レベルの `origination label="creator"`（EAD3 は最上位の作成者だけ）。それ以外の役割は `controlaccess` の名前の `role="..."` |
| 公開しているファイル | 所属する記述の `dao`。ファイルに題名がなければ記述の題名を書きます（EAD3 はファイルを書きません） |

`location` と `container_barcode` は、ほかのファイルと同じく、`site.yml` で `publish_locations` を指定しない限り出ません。

EAD の取り込み機能で読み戻すと、次を除いて、すべての項目が戻ります。段落の中の改行、2 文字の言語コード（`jpn`・`eng` などに直して書かれ、3 文字で戻ります）、場所と座標（取り込みは座標を EAD3 からしか読まないので、場所は件名として戻ります）、バーコード（取り込み側に列がありません）。

## EAC-CPF

`/eac/<人物・団体の番号>.xml` は、人物・家・団体ごとの典拠レコードです（EAC-CPF、2010 revised スキーマ）。名前（並べ替え用の読みは 2 つ目の名前の形として）、年代、説明文（`biogHist`）、典拠の URL（`entityId`）、そして結びついた記述ごとに `resourceRelation` を 1 つ（`creatorOf`、`subjectOf`、それ以外は `other` で役割名を添えます）書きます。人物・団体の表にあるものだけを書き、無いものは作りません。スキーマが値を求めるのにデータに無いところは、スキーマ自身の中立な値にしています。`maintenanceStatus` は `derived`、機関はサイトの機関、履歴は書き出した機械の 1 件だけです。人物・団体のページから、このファイルへリンクします。

人物・団体は多いことがあります（テスト用のサイトには 4,237 件）。Cloudflare 向けのビルドではファイルの数（1 回の配置で 20,000 まで）が問題になるので、ビルドが次のように決めます。まず末端の記述のページを優先します。ビルド全体の見積もりに人物・団体 1 件ごとに 1 ファイルを足して予算に収まれば、1 件ずつファイルにします。収まらなければ、20 MB までの数個のファイル（`/eac/agents.xml`、`/eac/agents-2.xml`、……）にまとめて書きます。中の 1 件ずつは完全な EAC-CPF レコードで、外枠の `eacCpfCollection` だけが標準にありません（EAC-CPF には複数のレコードをまとめる要素がありません）。まとめた場合、人物・団体のページにリンクは出ません。**まとめたファイルは ArchivesSpace に読み込まないでください**（4.2.1 で確認）。エラーは出ませんが、どの人物・団体にも全員分の名前・年代・識別子が付きます。1 件 1 ファイルの EAC-CPF か、下の MARC 典拠のファイルを使ってください。環境変数 `EAC=files|combined|off` で選べます。ふつうのウェブサーバ（`HOSTING=static`）は上限が無いので、いつも 1 件 1 ファイルです。

## MARC の典拠レコード

`/marc-auth/agents.xml` に、人物・家・団体ごとの MARC 21 の典拠レコードを、1 つの MARCXML の `<collection>` として入れます（20 MB を超えるときは `agents-2.xml`、……に分けます）。名前は 100（第 1 指示子は、家が 3、コンマのある名前と、姓が先に来る漢字・かな・ハングルの名前が 1、そのほかが 0）か 110 です。年代は 100 の `$d` に書き、年や日付として読めるときは 046 にも書きます。団体の年代で、年や日付として読めないものは 678 に書きます。並べ替え用の読みは 400 か 410、典拠の URL は 024、説明文は 678、機関は 040 です。記述との結びつきは書きません（EAC-CPF にあります）。ArchivesSpace 4.2.1 で読み込めますが、レコードの番号（001）は全件が最後の 1 件のものになります。また、このファイルや EAC-CPF から入れた人物・団体は、EAD から入った同じ人物・団体とは別の件になるので、手で統合してください。

## MARCXML

`/marc/<id>.xml` は、資料群ごとに 1 件の MARC 21 の書誌です。図書館の目録に入れるときに使います。どのフィールドに入れるかは、ArchivesSpace の MARC の書き出しに合わせています。

| 列 | MARC のフィールド |
|---|---|
| `identifier` | 099 |
| `title`、`date` | 245 の `$a`、`$f` |
| `date_begin`、`date_end`、`language` | 008。言語は 041 にも |
| `extent` | 300（数量ごとに 1 つ） |
| `dimensions` | 300 の `$c` |
| `physical_facet` | 340 |
| `level`、`arrangement` | 351 |
| `creator` | 1 人目は 100 か 110、2 人目からは 700 か 710 |
| `creator_note` | 720 |
| `notes`、`physical_characteristics`、`material_specifics`、`legal_status`、`file_plan`、`archivist_note`、`rules_conventions`、`description_dates` | 500 |
| `container` | 500（`Container: Box 3` の形） |
| `access_conditions`、`reproduction_conditions` | 506、540 |
| `abstract`、`scope_content` | 520（`abstract` が先で、第 1 指標は 3） |
| `preferred_citation` | 524 |
| `originals_location`、`copies_location` | 535 |
| `acquisition_source`、`custodial_history` | 541、561 |
| `separated_material`、`related_materials`、`admin_history` | 544、544、545 |
| `location`（`publish_locations` のときだけ） | 852 の `$c` |
| `language_note`、`finding_aids`、`publication_note` | 546、555、581 |
| `appraisal`、`accruals` | 583、584 |
| 役割が `subject` の人物・団体、`subjects`、`place` | 600 か 610、650、651 |
| 役割が `source` の人物・団体と、自分で決めた役割 | 700 か 710（役割は `$e`） |

- 書き出すのは最上位の記述だけです。下位の記述と、下位だけに付いた人物・団体・件名は入りません。それらには EAD3 を使ってください。
- 文字は書いたとおりに出します。名前や題名に句読点は足しません。カンマのある個人名は、姓が先の形として印を付けます。
- 出版国（008）は「不明」にし、座標は書きません。

## MODS と METS

資料群のファイル（デジタルオブジェクト）については、`/mods/<id>.xml` と `/mets/<id>.xml` も書き出します。公開のファイルが 1 つでもある資料群だけにあります。ArchivesSpace もデジタルオブジェクトの MODS と METS を書き出すので、どの項目をどこに入れるかは、その書き出しに合わせています。どちらも米国議会図書館のスキーマ（MODS 3.8、METS 1.12.1）で検証を通っています。

**MODS。** `modsCollection` の中に、ファイルのある記述 1 件につき `mods` を 1 つ置きます。その記述のページと、ファイルのアドレスは `location` に入ります。

| 列 | MODS の要素 |
|---|---|
| `title` | `titleInfo/title` |
| `creator` とそのほかの人物・団体 | `name`（`namePart`、MARC の役割コードを付けた `role`）。役割が `subject` のものは `subject/name` |
| `creator_note` | 役割が creator の `name` |
| `date`、`date_begin`、`date_end` | `originInfo/dateCreated`。正規化した日付には `encoding="w3cdtf"` |
| `extent`、`physical_characteristics`、ファイルの種類 | `physicalDescription` |
| `language` | `language/languageTerm`（ISO 639-2） |
| `scope_content` | `abstract` |
| `access_conditions`、`reproduction_conditions` | `accessCondition`（`restriction on access`、`use and reproduction`） |
| `notes`、`admin_history`、`custodial_history`、`acquisition_source`、`arrangement`、`appraisal`、`accruals`、`finding_aids`、`originals_location`、`copies_location`、`related_materials`、`publication_note`、`language_note` | `note` |
| `subjects`、`place` | `subject/topic`、`subject/geographic`（座標は `cartographics`） |
| `identifier` | `identifier` |
| 1 つ上の記述 | `relatedItem type="host"` |
| `archivist_note`、`rules_conventions`、`description_dates` | `recordInfo` |

**METS。** 資料群ごとに 1 つのファイルです。ファイルのある記述ごとに、Dublin Core を入れた `dmdSec`。すべてのファイルを並べた `fileSec`（`xlink:href` は絶対アドレス。分かれば `MIMETYPE` と `SIZE` も）。ファイルのある記述までの階層を表す、論理の `structMap`。

- ArchivesSpace との違いです。日付は `originInfo` の中に置きます（ArchivesSpace は `mods` の直下に置きます）。アクセス条件の type は MODS の登録簿の名前にします。親は `relatedItem type="host"` にします（ArchivesSpace は子を `constituent` として入れ子にします）。METS に入れるのは MODS ではなく Dublin Core です。MODS より小さく（大きな見本で 3 分の 2 ほど）、同じ記述の MODS は別のファイルにあるからです。ファイルのある記述より上の階層は、`structMap` に名前だけを書き、`dmdSec` は付けません。空の `amdSec` と、物理の `structMap` は書きません。
- 記述ごとではなく、資料群ごとに 1 ファイルにします。Cloudflare に置けるのは 1 サイトで 2 万ファイルまでだからです。1 ファイルが 20 MB を超える資料群は、`/mods/<id>.xml`、`/mods/<id>-2.xml` のように分けます（METS も同じ）。分けたものも、それぞれ完全なファイルです。1 つの記述は、どれか 1 つの中にだけあります。
- 書き出すのは、サイトのほかの書き出しと同じく、公開の記述とファイルだけです。

## RiC-O

`/rico/<id>.ttl` は、資料群全体を RiC-O 1.1（Turtle）で書き出したファイルです。対応づけは `rico-converter` 3.0.0 に沿い、データベースの表から直接作ります。

見積もったファイル数が `HOSTING` の上限に収まるとき（`HOSTING=static` では常に）、公開している記述ごとの `/rico/recordResource/<id>.ttl` と、人物・団体ごとの `/rico/agent/<id>.ttl` も書き出します。記述ごとのファイルには、その記述とインスタンスのトリプルに加えて、結びつく親・子・人物・件名・言語・場所の `rdfs:label` を入れます。`@base` と IRI は資料群ごとのファイルと同じです。資料群ごとのファイルは、どちらのモードでも残ります。`RICO=records|collections|auto` で切り替えられます（末端の記述のページと EAC-CPF の次に決まります）。

## ArchivesSpace

ArchivesSpace にこの記述を送るには、「Load via Spreadsheet」（一括取り込み）用のファイルを作ります。ArchivesSpace 4.2.1 のテンプレートに沿った形です。

```
node scripts/build-from-csv.mjs site --aspace-bulk aspace.csv
```

オプションです。

- `--aspace-root N`: サイトに複数のコレクションがあるときに、どれを出すかを指定します。`N` は、作ったデータの中の記述の番号です。1 つのファイルには 1 つのコレクションが入ります。
- `--aspace-ead ID` または `--aspace-uri URI`: 記述を受け取る ArchivesSpace 側のリソースです。省略すると、最上位の記述の識別子を EAD ID として使います。

知っておくことです。

- このファイルは、ArchivesSpace に**すでにあるリソースの下**に記述を追加します。コレクション自身の記述は行になりません。先にリソースを作っておいてください。コレクション自身の記述（全体の注記など）は移りません。
- ArchivesSpace のテンプレートと同じく、見出しの行の下に、平易な言葉の見出し行がもう 1 行付きます。
- `abstract`、`dimensions`、`physical_facet`、`material_specifics`、`legal_status`、`preferred_citation`、`separated_material`、`file_plan` は、対応する注記の列に書きます。`location`（`publish_locations` のときだけ）は、物理的な所在の注記に入ります。
- ArchivesSpace では、1 行に、種類ごとに注記の列が 1 つあります。そのため、`creator_note` と `notes` は 1 つの注記にまとまり、`archivist_note`、`rules_conventions`、`description_dates` も 1 つの注記にまとまります。自分で作った役割（たとえば `photographer`）は、作成者として書かれます。影響した行の数は、ビルドが表示します。
- 座標は移りません。地名は、地理的な件名として書かれます。
- `3 箱` のような数量は、数 3 と種類「箱」になります。取り込みでは、新しい種類は追加されません。ArchivesSpace の数量の種類の一覧に「箱」が無いと、記述は作られますが、**その数量は入りません**。そのことはジョブのログにしか出ません。ビルドは、ArchivesSpace 4.2.1 の標準の一覧に無い種類と、その数量の件数を表示します。お使いの一覧にまだ無ければ、先に一覧（統制値リストの「Extent Extent Type」）に足してください。ArchivesSpace が画面に出す種類の名前と同じでも一致します。ほかの数量の文字列は、形態の注記に入ります。
- 日付や数量が複数ある（`;` で区切った）ときは、`begin`、`begin_2`、`number`、`number_2` のように、それぞれ別の列に書きます。テンプレートにあるのは 2 組までです。3 組目からは列を足します。足した列も ArchivesSpace が読み込みます。数量が複数あるとき、範囲（portion）はどれも `part` になります。
- 日付の範囲が複数あり、`date` も `;` で同じ数に区切られているときは、1 つずつ割り当てます。数が合わないときは、`date` の文字列を独立した 1 つの日付として、範囲の前に書きます。該当する行の数は、ビルドが表示します。
- デジタルオブジェクト、容器（トップコンテナとインスタンス）、受入れ（accession）は書き出しません。`container` もスプレッドシートには移りません。
- 1 行の人物・主題がテンプレートの列数を超えるときは、列を足します。1 行に 11 件以上の件名は書かれず、その数がビルドに表示されます。
- 2026-12-11 に、小さなファイル（3 件）を動いている ArchivesSpace 4.2.1 に取り込みました。階層・日付・注記・人物・件名は入りました。一覧に無い種類の数量は入りませんでした。まず小さなコレクションを「検証のみ」で試し、ジョブのログを読んでください。このエラーがあっても、ジョブは「完了」で終わります。
- ArchivesSpace のスプレッドシートから CSV に戻す機能はありません。ArchivesSpace から取り込むときは、[ArchivesSpace から取り込む](../../aspace-import/)を参照してください。

## AtoM

AtoM 自身の記述用 CSV の列名は、`records.csv` で別名として読めます。大文字・小文字は区別しません。上の表の AtoM の列名はそのまま使えるので、AtoM から書き出した CSV を、ほとんど手直しせずに使えます。

- 複数の値の間の `|` は `;` として読みます。`generalNote`、`publicationNote`、`archivistNote` では、段落の区切りになります。
- 日付は最初の出来事だけを読みます。`2016-00-00` は `2016` になります。`eventActors` の名前はすべて作成者として読みます。
- `NULL` は空として読みます。`publicationStatus` が Draft なら非公開です。
- 一部の AtoM の列は、読み込まずに無視します（警告を 1 回出します）。たとえば `qubitParentSlug`、`accessionNumber`、`repository`、`script`、`genreAccessPoints`、`physicalObjectType`、`eventTypes`、`culture` です。`physicalObjectName` と `physicalObjectLocation` は、`container` と `location` として読みます（上の表を参照）。`|` で区切った複数の値は、`container` では `;` になります。
- AtoM の別のテンプレート（RAD、DACS）と、典拠レコードや受入れの CSV には対応していません。

## 言語コード

`language` には、2 文字または 3 文字の ISO 639 のコードを書きます。EAD3、ArchivesSpace、RiC-O には、3 文字（639-2/B）の形で渡します。主な 35 の言語は、変換表を内蔵しています。それ以外の 2 文字のコードは、そのまま渡します。ArchivesSpace は、それを受け付けません。

## 意図して対象にしないもの

ArchivesSpace の容器管理の仕組み（トップコンテナ、容器プロファイル、保管場所のレコード、インスタンス）、受入れ、資料管理上の出来事、利用者のアカウントは、記述の範囲ではありません。これらは、所蔵機関のシステムの中で毎日変わります。参照コード（3.1.1）と出所（3.2.4）が、そのシステムへの手がかりになります。記述が持つのは、資料がどの容器に入っているかを書いた文字だけです（`container`。バーコードと保管場所は、内部の列です）。
