# Timeline and subject cloud

## 2026-12-10

Added `/timeline/` and `/subjects/cloud/` (CollectionBuilder's Timeline and Subjects pages), static, no script.

- Year rule: same as the search index (first four digits of date_begin / date_end; one bound serves for both).
  A record spanning several years is counted in each year, so a year's number equals what the search page shows
  for from = to = that year (the link target). A decade counts a record once. Alternative (start year only)
  was rejected: its totals add up, but the number would not match the linked search result.
- Links go to `/search/#q=&from=Y&to=Y` (search.js reads the fragment; an empty query with a year range lists records).
  No per-year pages: zero extra files. Cost: following a year needs JavaScript; the bars and counts do not.
- Decades are `<details>` (open when there are 12 decades or fewer).
- Cloud: 5 size steps on a log scale between smallest and largest count, top 150 subjects shown in name order,
  count in the link text. Not done for agents: with thousands of names (e.g. 39k-record data) a cloud of 150 would
  show only the few most cited people and read as noise; the by-count index already covers it.
- Build check: 33k-record test data (39,394 pages): timeline 39 decades, 425 rows, 98 KB; 5,020 undated records; cloud 63 subjects.

2026-12-10: edited for the public release (test-data names and local paths removed).
