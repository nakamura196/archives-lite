---
title: EAD・EAC-CPF・MARC から取り込む
description: EAD 2002、EAD3、EAC-CPF、MARCXML のファイルを、サイトの元になる CSV のフォルダに変換する方法と、何を引き継ぎ、何を引き継げないかを説明します。
---

ArchivesSpace は EAD と MARC を取り込めます。このサイトは CSV から作るので、先に小さなコマンドでそれらのファイルを CSV のフォルダに変換します。アップロードも通信もしません。指定したファイルを読むだけです。

## 使い方

```
npm run import:xml -- finding-aid.xml records.xml --out my-site
SITE_DIR=my-site npm run build:site
```

- ファイルは 1 つ以上。形式は、先頭の要素（`<ead>`、EAC-CPF の `<eac-cpf>` か `<eac>`、または MARCXML の `<collection>` / `<record>`）から自動で判定します。形式が混ざっていてもかまいません。
- `--out DIR` が書き出すフォルダです。`records.csv`、`agents.csv`、`subjects.csv`、`files.csv`（中身があるもの）、`site.yml`、`import-report.txt` ができます。
- `--name`、`--agency`、`--language ja|en` で `site.yml` の値を決められます。指定しなければ、名前は最初の記録の題名、機関はファイルにある所蔵機関の名前、言語は日本語の文字が多ければ `ja` になります。
- すでに `records.csv` があるときは、`--force` を付けない限り上書きしません。

変換した結果は、サイトを作るときと同じ変換処理で検査します。誤りがあれば一覧に出して、終了コードを 1 にします。最後に、変えたことと引き継げなかったことの報告を出します。同じ文章が `import-report.txt` にも入ります。

## 何が 1 件の記録になるか

- **EAD:** 1 つのファイルが、最上位の記録（`archdesc`）と、その下の構成単位になります。`<c>` と `<c01>` から `<c12>` のどちらも読みます。`<dsc>` の中でも、入れ子でも読みます。
- **EAC-CPF:** `<cpfDescription>` 1 件が、記録ではなく人物・団体 1 件（`agents.csv` の 1 行）になります。下の「EAC-CPF の対応」を見てください。
- **MARCXML:** 書誌レコード 1 件が、最上位の記録 1 件になります。人物・家・団体の典拠レコード（リーダーの 06 が `z`）は、EAC-CPF と同じく、人物・団体 1 件になります。主題・題名・地名の典拠レコードと、削除済みのレコードは、警告を出して飛ばします。
- **階層。** `fonds`、`collection`、`subfonds`、`series`、`subseries`、`file`、`item` はそのまま使います。`recordgrp` は `fonds`、`subgrp` は `subfonds`、`class` は `series` にします。`otherlevel` は書かれた語から決めます（フォルダや箱は `file`）。階層を表す語でなければ、位置で決めます（下に構成単位があれば `series`、なければ `file`）。変えた場合と、階層が書かれていない場合は、報告に出ます。
- **ID。** 行の `id` は、取り込み全体で重ならなければ識別番号を使います。重なるときは `n<番号>` です。

## EAD の対応

| EAD（2002 と EAD3） | 列 |
|---|---|
| `unitid`（最初の 1 つ） | `identifier`。ほかの `unitid` は `notes` に「Other identifier」として入ります |
| `unittitle`（最初の 1 つ。`emph` などの印は取り除く。中の `unitdate` は日付として読む） | `title` |
| `unitdate`（`normal`、複数可）、`unitdatestructured` | `date`、`date_begin`、`date_end` |
| `physdesc` / `extent`、`physdescstructured`（数量と単位） | `extent`（数量ごとに 1 つ） |
| `physdesc` / `dimensions`、`physfacet`／`phystech` | `dimensions`、`physical_facet`／`physical_characteristics` |
| `origination`（`label` が役割） | `creator`、`source`、または役割の列 |
| `controlaccess` / `persname`、`corpname`、`famname`、`name`（`role` か `relator` が役割） | 人・団体。役割がなければ `subject` |
| `controlaccess` / `subject`、`genreform`、`occupation`、`function`、`title` | `subjects`（`source` 属性が語彙名。EAD3 の見出しの部分は「 -- 」でつなぐ） |
| 座標のある `controlaccess` / `geogname` | `place`、`latitude`、`longitude` |
| そのほかの `geogname` | `subjects` |
| `langmaterial` / `language@langcode` | `language`。説明文、コードのない文字、中身が空の `language` の横に書かれた文字は `language_note` |
| `dao`、`daogrp`/`daoloc`、`daoset` | `files.csv`（画像、PDF、IIIF の `info.json` かマニフェスト）。ほかのアドレスは `notes`。`daoset` の中で IIIF と並ぶ縮小画像は取り込まない（件数を数える） |
| `scopecontent`／`abstract` | `scope_content`／`abstract` |
| `bioghist` | `admin_history` |
| `custodhist` | `custodial_history` |
| `acqinfo`、`immediatesourceacquisition` | `acquisition_source` |
| `appraisal`、`accruals`、`arrangement` | `appraisal`、`accruals`、`arrangement` |
| `accessrestrict`、`userestrict` | `access_conditions`、`reproduction_conditions` |
| `otherfindaid`、`originalsloc`、`altformavail` | `finding_aids`、`originals_location`、`copies_location` |
| `relatedmaterial`／`separatedmaterial` | `related_materials`／`separated_material` |
| `bibliography` の `bibref`、`archref`、リストの項目 | `bibliography`（1 件を 1 行に。[列](../columns/)を見てください） |
| `bibliography` の段落などの文章 | `publication_note` |
| `index` と `indexentry`（人名・件名・題名と、その `ref` または `ptrgrp`） | `index`（1 行 `見出し \| 参照先; 参照先`）。下位の項目は「見出し -- 下位の見出し」の別の行になります（報告に出ます） |
| `processinfo` | `archivist_note`。`localtype="rules"` なら `rules_conventions`、`localtype="description_dates"` なら `description_dates` |
| `odd`、`note`、`didnote` | `notes` |
| `prefercite`、`legalstatus`、`materialspec`、`fileplan` | `preferred_citation`、`legal_status`、`material_specifics`、`file_plan` |
| `container`（1 つの構成単位の分をまとめて「box 1, folder 2」） | `container` |
| `physloc` | `location`（内部の情報。`publish_locations: yes` にしない限りサイトに出ません） |
| `conventiondeclaration`、`descrules`（ヘッダー） | 最上位の記録の `rules_conventions` |
| `maintenanceevent` の created と revised、`creation`、`change`（ヘッダー） | 最上位の記録の `description_dates` |
| `audience="internal"` | `published` を 0 に |

注記の段落は、空行で区切ります。リストは、1 項目を 1 行にして「- 」で始めます。年表は 1 項目を 1 行（「日付: 出来事」）にします。表は 1 行を 1 行にします。

## EAC-CPF の対応

2 つの形式を読みます。2010 年の形式（`<eac-cpf>`、名前空間 `urn:isbn:1-931666-33-4`）と、2.0 の形式（`<eac>`、名前空間 `https://archivists.org/ns/eac/v2`。`<eacCpf>` も受け付けます）です。1 つのファイルに `cpfDescription` が複数あるとき（2.0 の `multipleIdentities`）は、複数の人物・団体になります。

| EAC-CPF | `agents.csv` の列 |
|---|---|
| 認められた形の `identity/nameEntry/part`（2010 は `authorizedForm`、2.0 は `status="authorized"`。なければ、別形と示されていない最初の項目）。部分は「, 」でつなぎます（`Smith, John`）。すべて日本語か中国語の文字なら空白でつなぎます（`山田 太郎`） | `name` |
| `entityType`（2010 は本文、2.0 は `value`）の `person`、`corporateBody`、`family` | `kind`（`person`、`corporate`、`family`） |
| `existDates`（`date`、`dateRange` は「始まり-終わり」、終わりがなければ「始まり-」、`dateSet`）。書かれた文字のまま。なければ `standardDate` | `dates` |
| `biogHist`（段落、リスト、`chronList` は 1 項目を 1 行に） | `description` |
| http(s) のアドレスである `entityId`（2010）か `identityId`（2.0）。なければ名前の `valueURI` | `authority_uri` |
| `control/maintenanceAgency/agencyName` | `site.yml` の機関名（ほかのファイルが決めていないとき） |

人物・団体は名前で突き合わせます。同じ実行で読んだ EAD ファイルに同じ名前があれば、1 人（1 団体）として扱い、空のセルだけを EAC-CPF から埋めます。値のあるセルは変えません。どの記録からも指されていない人物・団体は `agents.csv` には書きますが、サイトは記録が役割の列（`creator`、`subject` など）で名前を挙げたときだけ表示するので、その件数を報告に出します。EAD ファイルと、その典拠レコードを一緒に読ませるのが通常の使い方です。

引き継がないものは、要素の名前を付けて件数を出します。使わなかった名前の形（`nameEntry`）、`useDates`、2 つ目以降の `entityId`、`description` のほかの要素（`occupations`、`functions`、`places`、`legalStatuses`、`mandates`、`languagesUsed`、`localDescriptions`、`generalContext`、`structureOrGenealogy`）、`relations`（`cpfRelation`、`resourceRelation` など）、`control` のうち機関名以外です。名前のない `cpfDescription` は飛ばして、件数に数えます。

## MARC の典拠レコードの対応

| MARC | `agents.csv` の列 |
|---|---|
| 100 $a $b $c（第 1 指示子が 3 なら家）、110 と 111 の $a $b | `name`、`kind` |
| 100 $d、なければ 046（$f $g か $s $t） | `dates` |
| 678 | `description` |
| 024 $a、または名前の $0 か $1 にある、最初の http(s) のアドレス | `authority_uri` |

ほかのフィールド（4XX の別の形、5XX の関係する名前、670 の出典など）は、引き継がないものとして件数を出します。人物・団体は、EAC-CPF と同じく名前で突き合わせます。

このサイトが人物・団体の多いときに書き出す、まとめたファイル（`/eac/agents.xml`）も読めます。

## MARCXML の対応

| MARC | 列 |
|---|---|
| 099 $a、なければ 035 $a、なければ 001 | `identifier` |
| 245 $a $b $k（と $n $p） | `title` |
| 245 $f（$g は「bulk: ...」）、なければ 260/264 $c、なければ 008 | `date`。年か年の範囲なら日付の範囲も |
| 300 $a $f | `extent`（フィールドごとに 1 つ） |
| 300 $b $c、340、538 | `physical_characteristics` |
| 351 $c、なければリーダー | `level` |
| 351 $a $b | `arrangement` |
| 041 $a、なければ 008 | `language` |
| 100、110、111 | 人・団体（役割は `creator`） |
| 700、710、711 | 人・団体。役割は $e か $4 から（former owner は `source`）。なければ `subject` |
| 600、610、611 | 人・団体（役割は `subject`） |
| 630、650、651、653、655、656、657 | `subjects`（細目は「 -- 」でつなぐ。語彙名は第 2 指示子か $2 から） |
| 720 | `creator_note` |
| 500 | `notes` |
| 506、540、542 | `access_conditions`、`reproduction_conditions` |
| 520 | `scope_content` |
| 524 | `preferred_citation` |
| 522、585 とそのほかの 5XX | `notes`（見出し付き） |
| 535 | `originals_location`、`copies_location`（第 1 指示子が 2 のとき） |
| 530、534 | `copies_location`、`originals_location` |
| 541 | `acquisition_source` |
| 544 | `related_materials` |
| 545 | `admin_history` |
| 546 | `language_note` |
| 555 | `finding_aids` |
| 561 | `custodial_history` |
| 504、510、581 | `publication_note` |
| 583、584 | `appraisal`、`accruals` |
| 852 $a | `site.yml` の機関名 |
| 856 $u | 画像、PDF、IIIF のアドレスなら `files.csv`。第 2 指示子が 2（関連資源）なら `notes` |

## 黙って捨てることはしません

- **列がないもの。** 列のない要素の文字は、見出しを付けて `notes` に入れます（「Exhibitions: ...」）。報告にも件数が出ます。要素と列の対応表は 1 つのファイルです（`packages/core/src/csv/import-map.ts`）。`records.csv` に列を足したときは、ここに 1 行足します。
- **捨てるもの。** 行き先のない要素（知らない要素、040 や 999 のような MARC のフィールド、注記の見出し `head`）は、要素ごとの件数を報告に出します。文字は CSV に入りません。
- **読まないもの:** 上に書いた以外の属性。`eadheader` と `control` のうち、題名・機関名・規則・記述日以外。ファイルの中へのリンク（`ref target`）。Web のアドレスのあるリンク（`extref` と EAD3 の `ref`）は「文字 (アドレス)」にします。`dao` と `daoloc` のうち、画像・PDF・IIIF の http(s) アドレスでないもの（その文字は `notes` に入ります）。

## 限界

- **日付。** 日付の範囲は、`normal`（`1900/1950`、`19000101/19501231`、`1900-1950`）から取ります。`normal` がなければ、文字が年、年の範囲、ISO の日付のときだけ取ります。それ以外は、`date` に文字を残し、範囲は付きません。年表と年の絞り込みには出ません。
- **改行。** 段落の中の改行は空白になります。XML では、ファイルの折り返しと区別できないためです。
- **役割。** `creator`、`subject`、`source` 以外の役割は、`site.yml` に宣言した列になります。列の名前にできない語は `subject` にします。人・団体の種類（個人・団体・家）は要素から決めます。ただの `name` は `agent_kind` に任せます。
- **同じ文字の別のもの。** 人・団体と主題は、文字が同じなら同じものとして 1 つにします。
- **読めないもの:** METS、MODS。`<archdesc>` が複数ある EAD。
- **EAC-CPF。** 人物・団体どうしの関係は引き継ぎません（人物・団体に関係の列がないため）。職業・場所・機能も同じです。試験には、架空のファイル 2 つ（形式ごとに 1 つ。どちらも EAC-CPF のスキーマで検査済み）と、フランス国立公文書館の公開の小さな EAC-CPF 試験用ファイル 51 件（変換器自身の試験入力。ほとんどは名前の項目がなく、何も壊れないことだけを示します）を使いました。
- **往復。** このサイトを EAD3（`ead/` のファイル）に書き出して取り込み直すと、記述の項目はすべて戻ります。戻らないのは、段落の中の改行、下の階層の作成者と `creator` 以外の役割（EAD3 のファイルに入っていないため）、ファイル、`creator_note`（作成者の人・団体として戻ります）です。`packages/core/test/import-xml.test.ts` が確かめています。
- **試したもの。** 架空のファイルと、ArchivesSpace のテスト用の例にある公開の EAD 2002 が 5 つ、MARCXML が 3 つ。ArchivesSpace から出た Yale 大学の公開の EAD3 が 35（1 つで最大 2,260 件）。記述の一部が日本語の公開の EAD 2002 が 2 つ。全体が日本語の目録と、件数の多い MARC のファイルは試していません。

## 安全について

ファイルは信頼できないものとして扱います。DTD も外部の実体も読みません。そのため、ファイルから別のファイルを読ませることも、通信させることもできません。大きな文字に展開される実体は拒否します。ファイルの大きさ、入れ子の深さ、要素の数にも上限があります。
