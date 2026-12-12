---
title: Shelves and the shelf report
description: Optional locations.csv and container_sizes.csv, and the command that tells staff which shelves still have room. The report is never part of the public site.
---

Shelf locations say where the material is, so most archives keep them private. This feature stays on the staff side: a command-line tool writes a report to a local folder, and the build never publishes it.

## What you add

The records already have `container`, `container_barcode` and `location` columns (see [CSV columns](../columns/)). Two optional files describe the shelves.

`locations.csv` has one row per shelf or place:

| Column | Meaning |
| --- | --- |
| `code` | Required. Matches the `location` value of the records (width, case and spaces are ignored). |
| `label` | Free text, for example `Main building, Room 2, Stack 4, Shelf 3`. One cell, so you choose how many levels to write. |
| `capacity` | The usable length of the shelf in **millimetres**, digits only (`900`). Empty means unknown. |

`container_sizes.csv` gives the width of each container type, again in millimetres. It is optional:

| Column | Meaning |
| --- | --- |
| `type` | The container name without its number: `Box` for `Box 3`, `箱` for `箱3`. |
| `width` | Width along the shelf, in millimetres. |

A container whose type is not in the file has an **unknown** width. The report says so and does not guess: such containers are counted but add no space, and the shelf is marked "at most" instead of showing a number as certain.

Put both files beside `records.csv` (or as sheets named `locations` and `container_sizes` in `records.xlsx`).

## Which records make one container

A `container` cell such as `Box 3, Folder 12; Box 4` holds two containers, `Box 3` and `Box 4`: the shelf unit is the text before the first comma. A container is counted **once**, however many records share it.

- With a barcode (`container_barcode`, `;`-separated in the same order as `container`) the barcode identifies the container, across collections. A record without a barcode counts as the same container when its collection has exactly one barcode for that container name.
- Without one, a container is identified by its top-level collection and its name, so `Box 1` of two different collections are two boxes.

`location` is either one value for all the containers of the row, or one value per container in order (`Stack A;Stack B`). Any other number of values cannot be paired, and the report lists the row.

## The shelf report

```sh
npm run report:locations -- <data folder> [--out DIR] [--lang en|ja]
```

It reads `records.csv` (all rows, published or not) and the two files, and writes three files to `DIR` (default `./locations-report`, which git ignores):

- `shelf-report.html`: one page, with `noindex`, no script and no external file.
- `shelf-report-shelves.csv`: one row per shelf, with capacity, containers, used and free millimetres, and a status (`free`, `free_at_most`, `over_capacity`, `unknown_capacity`).
- `shelf-report-containers.csv`: one row per container, with its location and a status (`ok`, `no_location`, `unknown_code`, `conflict`).

The report answers: which containers are on each shelf; used and free space; containers without a location; location codes that are not in `locations.csv`; and the same container given two different locations (it is counted once, on the first, and listed as a conflict). Without `locations.csv` the report still groups containers by the codes the records use, with the capacity unknown.

The tool refuses an `--out` folder inside `apps/public`. Keep the report out of the site folder and out of git, and share it only with staff.

## What the build does

If `locations.csv` or `container_sizes.csv` exists, the check prints warnings with **counts only** (containers without a location, unknown codes, containers with two locations, shelves over capacity), in the same style as the other messages; the codes themselves are left out of build logs. A malformed file (an unknown column, a capacity that is not a number, a repeated code) is an error.

The build never copies either file into the site and never offers them on the Data page. By default nothing about shelves reaches any output file. With `publish_locations: yes` the records' `location` values are published as before, and the container inventory page of a collection (`/collections/<id>/containers/`) also shows the `label` of each container's shelf. Capacities are never published.

## How it differs from ArchivesSpace

ArchivesSpace 4.2.1 models shelves as locations with a *location profile* (height, width, depth) and containers with a *container profile* (height, width, depth, an extent dimension and an optional stacking limit). Its space calculator packs the profiles into the location in three dimensions and answers how many more containers of a profile fit. archives-lite keeps one length: the shelf's usable width and the container's width, in millimetres. That answers "which shelves still have room?" from two small tables. Stacking, depth and height are not modelled, and a shelf where boxes are stacked will look fuller than it is.
