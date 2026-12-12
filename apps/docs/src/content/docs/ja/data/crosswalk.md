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

## EAD3

サイトは、コレクションごとに EAD3 を書き出します。ファイルは EAD3 のスキーマで検証を通っています。言語のコードは、EAD3 が求める 3 文字の形で書かれます（下の「言語コード」を参照）。

## MARCXML

`/marc/<id>.xml` は、資料群ごとに 1 件の MARC 21 の書誌です。図書館の目録に入れるときに使います。どのフィールドに入れるかは、ArchivesSpace の MARC の書き出しに合わせています。

| 列 | MARC のフィールド |
|---|---|
| `identifier` | 099 |
| `title`、`date` | 245 の `$a`、`$f` |
| `date_begin`、`date_end`、`language` | 008。言語は 041 にも |
| `extent` | 300（数量ごとに 1 つ） |
| `level`、`arrangement` | 351 |
| `creator` | 1 人目は 100 か 110、2 人目からは 700 か 710 |
| `creator_note` | 720 |
| `notes`、`physical_characteristics`、`archivist_note`、`rules_conventions`、`description_dates` | 500 |
| `access_conditions`、`reproduction_conditions` | 506、540 |
| `scope_content` | 520 |
| `originals_location`、`copies_location` | 535 |
| `acquisition_source`、`custodial_history` | 541、561 |
| `related_materials`、`admin_history` | 544、545 |
| `language_note`、`finding_aids`、`publication_note` | 546、555、581 |
| `appraisal`、`accruals` | 583、584 |
| 役割が `subject` の人物・団体、`subjects`、`place` | 600 か 610、650、651 |
| 役割が `source` の人物・団体と、自分で決めた役割 | 700 か 710（役割は `$e`） |

- 書き出すのは最上位の記述だけです。下位の記述と、下位だけに付いた人物・団体・件名は入りません。それらには EAD3 を使ってください。
- 文字は書いたとおりに出します。名前や題名に句読点は足しません。カンマのある個人名は、姓が先の形として印を付けます。
- 出版国（008）は「不明」にし、座標は書きません。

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
- ArchivesSpace では、1 行に、種類ごとに注記の列が 1 つあります。そのため、`creator_note` と `notes` は 1 つの注記にまとまり、`archivist_note`、`rules_conventions`、`description_dates` も 1 つの注記にまとまります。自分で作った役割（たとえば `photographer`）は、作成者として書かれます。影響した行の数は、ビルドが表示します。
- 座標は移りません。地名は、地理的な件名として書かれます。
- `3 箱` のような数量は、数 3 と種類「箱」になります。ArchivesSpace は、その種類の一覧を編集できる設定のときだけ、新しい種類を受け付けます。ほかの数量の文字列は、形態の注記に入ります。
- デジタルオブジェクト、容器（箱や書架）、受入れ（accession）は書き出しません。
- 1 行の人物・主題がテンプレートの列数を超えるときは、列を足します。1 行に 11 件以上の件名は書かれず、その数がビルドに表示されます。
- 動いている ArchivesSpace に対しては、まだ試していません。まず小さなコレクションで試してください。
- ArchivesSpace のスプレッドシートから CSV に戻す機能はありません。ArchivesSpace から取り込むときは、[ArchivesSpace から取り込む](../../aspace-import/)を参照してください。

## AtoM

AtoM 自身の記述用 CSV の列名は、`records.csv` で別名として読めます。大文字・小文字は区別しません。上の表の AtoM の列名はそのまま使えるので、AtoM から書き出した CSV を、ほとんど手直しせずに使えます。

- 複数の値の間の `|` は `;` として読みます。`generalNote`、`publicationNote`、`archivistNote` では、段落の区切りになります。
- 日付は最初の出来事だけを読みます。`2016-00-00` は `2016` になります。`eventActors` の名前はすべて作成者として読みます。
- `NULL` は空として読みます。`publicationStatus` が Draft なら非公開です。
- 一部の AtoM の列は、読み込まずに無視します（警告を 1 回出します）。たとえば `qubitParentSlug`、`accessionNumber`、`repository`、`script`、`genreAccessPoints`、`physicalObjectName`、`eventTypes`、`culture` です。
- AtoM の別のテンプレート（RAD、DACS）と、典拠レコードや受入れの CSV には対応していません。

## 言語コード

`language` には、2 文字または 3 文字の ISO 639 のコードを書きます。EAD3、ArchivesSpace、RiC-O には、3 文字（639-2/B）の形で渡します。主な 35 の言語は、変換表を内蔵しています。それ以外の 2 文字のコードは、そのまま渡します。ArchivesSpace は、それを受け付けません。

## 意図して対象にしないもの

物理的な保管場所、容器、受入れ、資料管理上の出来事、利用者のアカウントは、記述の範囲ではありません。これらは、所蔵機関のシステムの中で毎日変わります。参照コード（3.1.1）と出所（3.2.4）が、そのシステムへの手がかりになります。
