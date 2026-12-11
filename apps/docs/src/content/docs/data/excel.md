---
title: Excel and character encoding
description: What file types and encodings are read, how to keep ids and dates intact in Excel, and how to use Google Sheets.
---

## Input formats

The converter reads:

- a **UTF-8 CSV**, with or without a BOM;
- a **Shift_JIS CSV** (what "CSV" gives in Excel on Japanese Windows); the encoding is detected for each file;
- an **`.xlsx` workbook**, with sheets named `records`, `agents`, `subjects` and `files` (if no sheet is named `records`, the first sheet is used);
- the **CSV link of a Google Sheet** (below).

Not read: UTF-16 ("Unicode text" in Excel). Save as CSV UTF-8 instead.

One difference to know: in a Shift_JIS file the wave dash `〜` (U+301C) comes back as `～` (U+FF5E), because Shift_JIS has one code for both and Windows reads it as the second. The text is kept as the user wrote it on Windows.

In an `.xlsx` file, values are used as stored. Formulas give their last calculated value. Styles and merged cells are ignored. The reader has been tested with a workbook written by a library, not yet with one saved by Excel itself, so check the result the first time.

## Excel rewrites values silently

When Excel opens a CSV it guesses a type for each cell and changes the value.

- **Ids and call numbers:** `001` becomes `1`; `1-2` may become a date.
- **Dates:** `1952-05` may become `1952/5/1`.
- **Long numbers:** more than 15 digits are rounded.

The check catches some of this (numbers like `1.23E+05`, dates written `1926/4/1`, date serials) and reports it. It cannot see a lost leading zero.

How to avoid it:

1. Do not open the CSV by double-clicking. In Excel use *Data → From Text/CSV* and set `id`, `parent_id`, `identifier`, `date`, `date_begin` and `date_end` to **Text**.
2. In an `.xlsx`, format those columns as Text before you type.
3. Or work in Google Sheets or LibreOffice Calc.
4. If you save a CSV from Excel, choose "CSV UTF-8".

## Google Sheets

Two kinds of link work:

- **Published to the web** (*File → Share → Publish to the web*, choose CSV): a link ending in `/pub?...`. The converter asks for CSV output.
- **Shared with "anyone with the link"**: an ordinary link ending in `/edit#gid=...`; it is turned into the sheet's CSV export address.

One link is one sheet, so give `agents.csv` and the others as separate links with the options of `scripts/build-from-csv.mjs` (`--agents`, `--subjects`, `--files`). If the sheet is not public, the answer is a web page, and the converter says so. This path has not yet been tried against a real sheet.
