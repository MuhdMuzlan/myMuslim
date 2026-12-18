import { passageProgress } from "../features/goals/model.ts";
import test from "node:test";
import assert from "node:assert/strict";
import {
  dateKey,
  empty,
  mark,
  today,
  grade,
  dueCards,
  counts,
  offset,
} from "../features/goals/model.ts";
const start = today(empty, "2026-12-31");
test("passages prioritise missed ayat, then new ones, and reopen when due", () => {
  const p = { chapter: 112, first: 2, last: 3 };
  let j = grade(start, "112:3", false);
  assert.equal(passageProgress(j, p).target, "112:3");
  j = grade(j, "112:3", true);
  assert.equal(passageProgress(j, p).target, "112:2");
  j = grade(j, "112:2", true);
  assert.equal(passageProgress(j, p).ready, 2);
  assert.equal(passageProgress(today(j, "2027-01-01"), p).ready, 0);
});
test("Malaysia midnight starts a fresh plan and retains six previous days", () => {
  assert.equal(dateKey(Date.parse("2026-12-31T15:59:59Z")), start.day);
  assert.equal(dateKey(Date.parse("2026-12-31T16:00Z")), "2027-01-01");
  let j = mark(start, "read", ["2:255"]);
  for (let i = 1; i <= 7; i++) j = today(j, offset(start.day, i));
  assert.equal(j.read.length, 0);
  assert.equal(Object.keys(j.history).length, 6);
  assert.equal(j.history[start.day], undefined);
});
test("reading, ratings and lesson review count independently, with undo", () => {
  let j = grade(mark(start, "read", ["1:1", "1:1"]), "1:1", false);
  j = mark(mark(j, "lessons", ["madd"]), "lessons", ["madd", "recall"]);
  assert.deepEqual(counts(j), { read: 1, recall: 1, lessons: 2 });
  assert.equal(mark(j, "read", ["1:1"], true).read.length, 0);
});
test("recall retries are due immediately and early successes never skip an interval", () => {
  let j = grade(start, "1:1", false);
  assert.deepEqual(dueCards(j), ["1:1"]);
  j = grade(grade(j, "1:1", true), "1:1", true);
  assert.deepEqual(dueCards(j), []);
  assert.deepEqual(j.cards["1:1"], { level: 1, due: "2027-01-01" });
  j = today(j, "2027-01-01");
  assert.deepEqual(dueCards(j), ["1:1"]);
  assert.deepEqual(grade(j, "1:1", true).cards["1:1"], {
    level: 2,
    due: "2027-01-04",
  });
});
