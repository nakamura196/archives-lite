---
title: 表示と About ページ
description: display.yml で記述に表示する項目・ヘッダーのメニュー・色を選び、about.md で About ページを作ります。
---

`site/` に置く 2 つの任意のファイルで、コードを触らずにサイトの見た目を変えられます。

## display.yml

どの部分も任意です。書かなければ既定のままです。

```yaml
fields:                # 記述のページに出す項目。この順に並ぶ
  - identifier
  - scope_content
  - field: date_expression
    en: Date           # 言語ごとに自分の見出しを付けられる
    ja: 年代
  - extent
nav:                   # ヘッダーのメニュー。この順に並ぶ
  - /collections/
  - /subjects/
  - path: /about/
    en: About
    ja: このサイトについて
colors:
  accent: "#8a2d1f"        # リンクとボタン
  accent_hover: "#b5432f"
child_list: auto       # 記述のページで下位の記述をどう並べるか。cards、table、auto
child_page_size: 100   # 記述のページの 1 頁あたりの下位の記述の件数（既定 50）
child_columns:         # 表の列。この順に並ぶ
  - identifier
  - title
  - field: date_expression
    en: Date
    ja: 年代
  - extent
```

**fields。** 使える名前は `identifier`、`date_expression`、`extent`、`creator_note`、`custodial_history`、`scope_content`、`arrangement`、`access_conditions`、`reproduction_conditions`、`notes` です。`records.csv` の任意の列（`admin_history`、`abstract`、`container` など）も使えます。書かなかった項目は、記述のページのどこにも出ません。未知の名前があるとビルドが止まります。名前だけを書くと、標準の見出しのままです。

**nav。** この一覧がメニュー全体を置き換えます。組み込みの `/collections/`、`/agents/`、`/subjects/`、`/data/`、`/about/`、`/timeline/` には見出しは要りません。既定のメニューには、`/data/` と、About ページがあるときの `/about/` が入ります。`/timeline/` は、書いたときだけ出ます。それ以外のパス（外部のページなど）には、言語ごとの見出しが必要です。

**colors。** `accent` と `accent_hover` を `#rgb` か `#rrggbb` で指定します。

**child_list。** `cards`（既定）は、下位の記述を 1 件ずつカードにし、すべての項目を出します。`table` は、1 件を 1 行にし、`child_columns` の列を並べます。行を押すと、その記述の全体が下に開きます。`#r<id>` へのリンクで来ると、その行が開いた状態になります。さらに下位の記述を持つものは、行を開く代わりに、自分のページへのリンクになります。`auto` は、そのページの下位の記述がどれも下位の記述を持たないときだけ表にします。表計算で作った目録のような長い平らな一覧は表になり、上の階層はカードのままです。行を開閉するのはタイトルだけです。ほかの欄の文字は選んでコピーできます。開いた行には「リンクをコピー」（`/r/#<番号>` の短いリンク。1 頁の件数や並びが変わっても使えます。押すとその行が選ばれた状態になります）と「引用をコピー」（そのアドレスを含む引用の 1 行）があります。アドレスには site.yml の `url` を使います。表の見出しは、下へ送っても画面の上に残ります。表の上の「すべて開く」で、すべての行を開いたり閉じたりできます。選んだ状態はブラウザが覚え、次の頁でもそのままです。狭い画面では、1 行が見出しつきの段組みになります。

**child_page_size。** 記述のページの 1 頁に並べる下位の記述の件数です。10 から 1000 まで。既定は 50 です。小さくすると頁（とファイル）が増え、大きくすると 1 頁が長くなります。

**child_columns。** `fields` と同じ名前に加えて、`title`、`level`、`creator`（リンクつきの作成者）が使えます。タイトルは必ず出ます。書かなかったときは先頭に入ります。この部分を書かなければ、列は `identifier`、`title`、`date_expression`、`extent`、`creator` です。値の無い項目は空欄になります。

できないこと: ダークモードの色、コレクションごとの設定。

字下げにはタブでなく空白を使ってください。誤りは行番号つきで知らせます。

## about.md

About ページの Markdown ファイルです。最初の `# 見出し` がページの題名になります。ファイルがなければ、About ページは作られません。メニューに加えるには、`display.yml` の `nav` に `/about/` を書きます（`display.yml` がなければ、メニューには初めから入ります）。

## Data ページ

記述のページの EAD3・EAD 2002・MARCXML・MODS・METS のリンクは、ブラウザで XML のまま開きます。保存するときは「リンク先を別名で保存」を使います。RiC-O（Turtle）は、ブラウザが表示できない形式なので、小さなスクリプトで文字として表示します。ファイル自体の配信の形式は `text/turtle` のままです。JavaScript が動かない環境では、ダウンロードになります。

`/data/` は自動で作られます。件数と、組み立て時に作る集計（資料群ごとの記述・ファイルの数、年の範囲、日付の無い記述の数。記述のレベルごとの数。ISAD(G) の必須の 6 要素を書いた記述の数）、公開分の CSV へのリンク、項目の一覧、EAD3・EAD 2002・EAC-CPF・MARCXML・MODS・METS・JSON・RiC-O・IIIF・サイトマップへのリンクが出ます。ここに出すライセンスの文は、環境変数 `PUBLIC_DATA_LICENSE` で指定します。

`/json/<id>.json` は、プログラムでデータを読むためのファイルで、資料群ごとに 1 つです。`format`（`archives-lite-collection`）、`version`（1）、`generated`、`collection`（資料群の id）、`repository`、ツリーの順に並んだ `records` が入ります。各記述には、`records.csv` の項目のうち空でないもの、`parent_id`、`position`、`page`（その記述の頁のアドレス）が入ります。人物・団体（`role` 付き）、主題、ファイルがあれば、`agents`、`subjects`、`files` も入ります。静的なファイルなので、条件を付けて問い合わせることはできません。読み込んだ側で絞り込んでください。
