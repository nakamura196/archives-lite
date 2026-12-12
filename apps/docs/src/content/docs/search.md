---
title: Search and browsing
description: How search, the quick-search palette and the people and subject indexes work on the public site.
---

All of this runs in the visitor's browser over files built in advance. No server is needed.

## Search

Search matches substrings in a prebuilt index, so Japanese text needs no word splitting. The search page is `/search/`.

### Advanced search

Several words find the records that contain all of them. "詳しい条件" under the search box opens a form with one row per condition. Each row has an operator (含む, または, 除く), a field and the words. The form writes the query into the search box, and a query typed there is shown as rows, so both ways give the same result and the same link.

| Typed in the box | Finds |
|---|---|
| `写真 国会` | records with both |
| `写真 OR 絵葉書` | records with either. `OR` is in capitals |
| `-写真` | leaves out records with the word |
| `"annual report"` | the words in this order, with the space between them |
| `題名:写真` | the word in one field |

- Fields: `題名` (or `title`), `内容` (`notes`: descriptions, notes, extent, containers), `名前` (`name`), `主題` (`subject`), `識別子` (`id`). For dates, use the range of years.
- `OR` ties its neighbours first: `写真 OR 絵葉書 国会` means (写真 or 絵葉書) and 国会. There are no brackets.
- Operators combine: `-名前:山田`, `題名:"annual report"`. Full-width spaces, colons, quotes, hyphens and `ＯＲ` work too.
- To search for a text that looks like an operator, put it in quotes: `"-5"`, `"OR"`.
- A query made only of excluded words needs the whole index. On a site with more than 4 index files (about 1 MB), give a word or a range of years as well.

### Old and variant kanji

Searching 国 also finds 國, and 会 also finds 會. Searching 録 finds 錄, and 写真 finds 寫真. It works in both directions, and a variant spelling in a result is highlighted too.

How it works: the site compares "match keys", not the stored text. Each character is first normalised (NFKC, lower case) and then old and variant forms are replaced by the current form. The text you see is never changed. The table has 320 pairs: 302 old-to-new pairs from Unicode's Unihan data (the old forms of the Jōyō kanji table) and 18 glyph variants seen in OCR output (such as 敎/教 and 淸/清). The table is written into the search index at build time, so the build and the browser always use the same one.

Some pairs are left out on purpose, because they are disputed or would give false hits: edge-variant forms such as 邉, 嶋, personal-name variants such as 冨 and 峯, 巖 and 窗. Several old forms can map to one current form (辨, 瓣 and 辯 all become 弁). A site built from CSV can add its own pairs with `search_variants` in `site.yml` (see [Site settings](../configuration/)).

### Searching by year

You can search by year without typing a word. In the search page, give only a range of years (for example from 1871 to 1871, or 1960 to 1969). The site then lists the records whose dates overlap the range. A record dated 1950-1965 belongs to every year from 1950 to 1965. Records with no date are never in a range. If you give a word as well, only records that match both are shown.

The bars of the year histogram on the home page (aspace theme) count records the same way, and each bar links to a search for that year. So a bar's number, the number on the Timeline page and the number of search hits for the same year agree.

### Searching inside a record

A record page with records below it has a search box above that list. It searches the record and everything below it. "詳しい条件" next to the box opens the search page with the same scope and the condition rows open. On the search page the scope is a chip ("範囲：<title> 以下 ×"); click it to search the whole site again.

### Narrowing and sorting the results

Beside the results:

- Sort by relevance, title, year or identifier, in either direction. Within a record page the list stays in archival order; sorting belongs to the search page.
- Rows per page: 20, 50 (the default) or 100.
- Facets: level, collection, names and subjects. Once a collection (or a record) is chosen, "この中の区分" lists the parts directly below it that hold hits, so you can go down one level at a time. A part is listed only when it has records of its own below it. Long names are cut with "…"; point at one to see it whole.

## Quick search (palette)

Press `⌘K` (Mac) or `Ctrl+K` on any page. A small window opens. Type to see matching record titles, people and subjects. Use `↑` and `↓` to choose and `Enter` to open. If nothing is chosen, `Enter` opens the full search page with what you typed. *閉じる* (Close), `Esc` or a tap outside the window closes it.

- It works with Japanese input. While an input method is composing text, `Enter` and the arrow keys belong to the input method (for example, to confirm a conversion), and the palette ignores them.
- It also shows the records you viewed recently. They are kept only in your browser (local storage) and are never sent anywhere.
- On a record page, the `←` and `→` keys go to the previous and next sibling record.
- Without JavaScript, the search box in the header and all links still work.

## People and subject indexes

The people and organisations index (`/agents/`) and the subjects index (`/subjects/`) each come in two orders, both as ordinary static pages:

- By name: `/agents/` and `/subjects/`.
- By number of records: `/agents/by-count/` and `/subjects/by-count/`. Entries with the same count are in name order.

A box above the list filters every name at once, not only the current page.

When sorting by name:

- Leading brackets, punctuation and spaces are ignored, so 「（近藤啓吾）」 is filed under 近 and not before every other name.
- Kanji are in JIS order, which roughly follows the on-reading of the first character. This is not the true reading order of the name. To sort by the real reading, give the reading in the `sort_name` column of `agents.csv` or `subjects.csv` (see [CSV columns](../data/columns/)).
