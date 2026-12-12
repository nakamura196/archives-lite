import { test } from "node:test";
import assert from "node:assert/strict";
import { parseQuery, writeQuery, compile, matches } from "../../apps/public/public/search-query.js";

const short = (q) => parseQuery(q).map((r) => `${r.op} ${r.field}:${r.text}`);

test("words, OR, exclusion, phrase and field", () => {
  assert.deepEqual(short("写真 国会"), ["and :写真", "and :国会"]);
  assert.deepEqual(short("写真 OR 絵葉書 国会"), ["and :写真", "or :絵葉書", "and :国会"]);
  assert.deepEqual(short('-名前:山田 題名:"annual  report"'), ["and title:annual report", "not name:山田"]);
  assert.deepEqual(short("Title:map"), ["and title:map"]);
});

test("full-width typing", () => {
  assert.deepEqual(short("題名：写真　ＯＲ　“a b”　－主題：地図"), ["and title:写真", "or :a b", "not subject:地図"]);
});

test("what is not an operator stays a word", () => {
  for (const w of ["OR", "or", "-", "http://e.org/a", "1871-1880", '15"', '"abc', "題名:", "ー", "アルバム"])
    assert.deepEqual(short(w), [`and :${w}`], w);
  assert.deepEqual(short("写真 OR"), ["and :写真", "and :OR"]);
  assert.deepEqual(short('"-5" "OR" "題名:x"'), ["and :-5", "and :OR", "and :題名:x"]);
  assert.deepEqual(short('"" ""'), []);
});

test("form rows become a query that reads back as the same rows", () => {
  assert.equal(writeQuery([
    { op: "and", field: "title", text: "写真" }, { op: "not", field: "name", text: "山田" }, { op: "or", field: "title", text: "絵葉書" },
  ]), "題名:写真 OR 題名:絵葉書 -名前:山田");
  // Each word of a row takes its operator and field; quotes keep a phrase together.
  assert.equal(writeQuery([{ op: "and", field: "title", text: "写真 昭和" }, { op: "not", field: "", text: 'a "b c"' }]),
    '題名:写真 題名:昭和 -a -"b c"');
  assert.equal(writeQuery([{ op: "and", field: "", text: " " }]), "");
  for (const text of ["-5", "OR", "題名:x", "--a", '"a b"', '15"'])
    for (const op of ["and", "not"]) for (const field of ["", "notes"]) {
      const rows = parseQuery(writeQuery([{ op, field, text }]));
      assert.deepEqual(rows, [{ op, field, text: text === '"a b"' ? "a b" : text }], text);
    }
});

test("matching", () => {
  const f = { title: "写真 帖", notes: "annual report", name: "山田", subject: "国会", id: "a-1" };
  f[""] = Object.values(f).join("\n");
  const hit = (q) => matches(compile(parseQuery(q), (s) => s.toLowerCase()), f);
  for (const q of ["写真 国会", "地図 OR 写真 国会", "題名:写真 -題名:国会", '"Annual Report"', "-地図", "", "ID:A-1"]) assert.ok(hit(q), q);
  for (const q of ["写真 地図", "地図 OR 写真 外交", "写真 -名前:山田", '"report annual"', "題名:国会", "-国会"]) assert.ok(!hit(q), q);
});
