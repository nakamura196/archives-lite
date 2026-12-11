// Where the CSV comes from: a Google Sheets link is turned into its CSV download URL.

/**
 * A Google Sheets URL as a CSV URL. Accepted:
 * - "Publish to the web" links (…/spreadsheets/d/e/<key>/pub?…): output=csv is set;
 * - ordinary links (…/spreadsheets/d/<id>/edit#gid=<n>): turned into …/export?format=csv&gid=<n>
 *   (works only when the sheet is shared as "anyone with the link can view").
 * Other URLs are returned unchanged.
 */
export function googleSheetsCsvUrl(url: string): string {
  // Parsed with regular expressions: core is typed without the DOM or Node globals (no URL class).
  const m = url.match(/^https:\/\/docs\.google\.com(\/spreadsheets\/[^?#]*)(\?[^#]*)?(#.*)?$/);
  if (!m) return url;
  const [, path, query = "", hash = ""] = m;
  const gid = query.match(/[?&]gid=(\d+)/)?.[1] ?? hash.match(/gid=(\d+)/)?.[1] ?? null;
  const pub = path.match(/^\/spreadsheets\/d\/e\/([^/]+)\/pub/);
  if (pub) return `https://docs.google.com/spreadsheets/d/e/${pub[1]}/pub?${gid ? `gid=${gid}&` : ""}single=true&output=csv`;
  const id = path.match(/^\/spreadsheets\/d\/([^/]+)/)?.[1];
  if (!id || id === "e") return url;
  return `https://docs.google.com/spreadsheets/d/${id}/export?format=csv${gid ? `&gid=${gid}` : ""}`;
}
