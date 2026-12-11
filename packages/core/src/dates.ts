// Normalise the date strings found in real catalogues into ISO 8601 bounds.
// Handles: YYYY, YYYY-MM, YYYY-MM-DD, EDTF-style intervals "A/B",
// packed YYYYMMDD and the "99" filler used for unknown parts (e.g. 1895-99-99, 19220399).

const ISO = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/;
const PACKED = /^(\d{4})(\d{2})(\d{2})$/;

/** Return an ISO date with unknown parts dropped, or null when the value carries no date. */
export function normaliseDatePart(raw: string): string | null {
  const s = raw.trim();
  let y: string, m: string | undefined, d: string | undefined;
  const iso = ISO.exec(s);
  const packed = PACKED.exec(s);
  if (iso) [, y, m, d] = iso as unknown as [string, string, string?, string?];
  else if (packed) [, y, m, d] = packed as unknown as [string, string, string, string];
  else return null;
  if (y === "9999") return null;
  if (!m || m === "99" || m === "00") return y;
  if (Number(m) < 1 || Number(m) > 12) return y;
  if (!d || d === "99" || d === "00") return `${y}-${m}`;
  if (Number(d) < 1 || Number(d) > 31) return `${y}-${m}`;
  return `${y}-${m}-${d}`;
}

export interface DateRange {
  begin: string | null;
  end: string | null;
}

/** Parse a single date or an interval "A/B". Unparseable input yields nulls. */
export function parseDateRange(raw: string | null | undefined): DateRange {
  if (!raw) return { begin: null, end: null };
  const parts = raw.split("/");
  if (parts.length === 2) {
    return { begin: normaliseDatePart(parts[0]), end: normaliseDatePart(parts[1]) };
  }
  const one = normaliseDatePart(raw);
  return { begin: one, end: one };
}

/** A human-readable expression for a normalised range. */
export function formatDateRange(r: DateRange): string | null {
  if (!r.begin && !r.end) return null;
  if (r.begin === r.end) return r.begin;
  return `${r.begin ?? "?"}–${r.end ?? "?"}`;
}
