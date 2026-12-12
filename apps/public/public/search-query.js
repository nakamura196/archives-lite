// The query language of the search page (search.js), kept apart so it can be tested without a browser.
//
//   写真 国会          both words
//   写真 OR 絵葉書     either word. OR binds its neighbours first: a OR b c = (a or b) and c
//   -写真              leaves out the records that contain the word
//   "annual report"    the words in this order, with the space between them
//   題名:写真          the word in one field (names in FIELDS); works with - and with "..."
//
// Full-width spaces, quotes, colons, hyphens and ＯＲ work too, as they are common in Japanese typing.
// A query is a list of rows { op: "and" | "or" | "not", field, text }, the same rows the form shows.
// "or" ties a row to the row before it. There are no brackets.

/** Field key -> names accepted before the colon. The first name is the one written by the form. */
export const FIELDS = {
  title: ["題名", "タイトル", "title"],
  notes: ["内容", "注記", "notes"],
  name: ["名前", "name"],
  subject: ["主題", "件名", "subject"],
  id: ["識別子", "id"],
};
const fieldOf = {};
for (const key of Object.keys(FIELDS)) for (const name of FIELDS[key]) fieldOf[name] = key;

const OPEN = /["“”＂]/;
const NOT = /^[-－−](?=\S)/;
const OR = /^(?:OR|ＯＲ)$/;

/** Words of a text. A word that starts with a quote runs to the next quote; one that is never closed is an
 *  ordinary character. With `plain`, only spaces and quotes count (the text of one form row). */
function tokens(text, plain) {
  const out = [];
  let rest = String(text).trim();
  while (rest) {
    const all = rest;
    let not = false, field = "";
    if (!plain) {
      if (NOT.test(rest)) { not = true; rest = rest.slice(1); }
      const m = /^([^\s:："“”＂]+)[:：](?=\S)/.exec(rest);
      const key = m && fieldOf[m[1].normalize("NFKC").toLowerCase()];
      if (key) { field = key; rest = rest.slice(m[0].length); }
    }
    let word, quoted = false;
    const end = OPEN.test(rest.charAt(0)) ? rest.slice(1).search(OPEN) : -1;
    if (end >= 0) {
      quoted = true;
      word = rest.slice(1, end + 1).replace(/\s+/g, " ").trim();
      rest = rest.slice(end + 2);
    } else {
      word = /^\S+/.exec(rest)[0];
      rest = rest.slice(word.length);
    }
    const bare = !quoted && !not && !field;
    if (word) out.push({ word, not, field, or: !plain && bare && OR.test(word) });
    if (rest.length >= all.length) break; // cannot happen; keeps a mistake here from hanging the page
    rest = rest.trimStart();
  }
  return out;
}

/** Text of a query -> rows, with the excluded ones last. */
export function parseQuery(q) {
  const yes = [], no = [];
  const list = tokens(q, false);
  let or = false;
  list.forEach((t, i) => {
    // OR needs a word on both sides; otherwise it is searched as a word.
    if (t.or && yes.length && i + 1 < list.length && !or) { or = true; return; }
    if (t.not) no.push({ op: "not", field: t.field, text: t.word });
    else yes.push({ op: or ? "or" : "and", field: t.field, text: t.word });
    or = false;
  });
  return yes.concat(no);
}

/** One word as it must be written to be read back as the same word. */
function written(word, field) {
  const t = tokens(word, false);
  const same = t.length === 1 && t[0].word === word && !t[0].not && !t[0].field && (!t[0].or || field);
  return same ? word : '"' + word.replace(/["“”＂]/g, "") + '"';
}

/** Rows of the form -> text of the query. Each word of a row takes the row's operator and field. */
export function writeQuery(rows) {
  const yes = [], no = [];
  for (const row of rows) {
    for (const t of tokens(row.text, true)) {
      const word = (row.field ? FIELDS[row.field][0] + ":" : "") + written(t.word, row.field);
      if (row.op === "not") no.push("-" + word);
      else yes.push((row.op === "or" && yes.length ? "OR " : "") + word);
    }
  }
  return yes.concat(no).join(" ");
}

/** Text shown in a form row: a phrase keeps its quotes. */
export const rowText = (row) => (/\s/.test(row.text) ? '"' + row.text + '"' : row.text);

/** Rows -> { any, not } with normalised words: every group of `any` needs one of its terms. */
export function compile(rows, norm) {
  const any = [], not = [];
  for (const row of rows) {
    const text = norm(row.text).replace(/\s+/g, " ").trim();
    if (!text) continue;
    const term = { field: row.field, text };
    if (row.op === "not") not.push(term);
    else if (row.op === "or" && any.length) any[any.length - 1].push(term);
    else any.push([term]);
  }
  return { any, not };
}

/** Does a record match? `fields` has normalised text under each key of FIELDS, and under "" for everything. */
export function matches(query, fields) {
  const has = (t) => fields[t.field].includes(t.text);
  return query.any.every((group) => group.some(has)) && !query.not.some(has);
}
