---
title: Printable finding aid
description: Each collection has a page that lists all its records in one printable document, for the browser's print or save-as-PDF.
---

Every collection has a printable finding aid at `/collections/<id>/finding-aid/`. A link to it is at the foot of each record page.

The page lists every record of the collection in the order of the tree. Each record has a heading with its level and title, followed by its fields. People and subjects are written as plain text, so the printout has no dead links. A table of contents comes first. It lists the records that have children.

There is a "print / save as PDF" button on the page. It opens the browser's print dialog. Choose *Save as PDF* there if you want a file. The print layout hides the site header and footer, keeps each entry on one page and starts the table of contents on a page of its own. The address is written after each outside link.

The page is not offered to search engines. There is no PDF made by the server, because nothing runs on the server.

## Large collections

A page with too many records would freeze the print dialog and the browser. So a collection with more than 1,500 records is split. `/finding-aid/` then becomes an index, and the records are in parts of up to 1,500 (`/finding-aid/part/1/`, `/finding-aid/part/2/` and so on), in the order of the tree.

## Settings

These are environment variables for the build (see [Site configuration](../configuration/)).

| Variable | Default | Meaning |
|---|---|---|
| `PUBLIC_FINDING_AID` | `on` | `off` builds no finding-aid pages and no link to them. |
| `PUBLIC_FINDING_AID_MAX` | `1500` | The most records in one page. A larger collection is split into parts. |

The fields shown and their labels follow your `display.yml` (see [Display and About page](../display/)).
