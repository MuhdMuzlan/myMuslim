import test from "node:test";
import assert from "node:assert/strict";
import {
  grade,
  empty,
  today,
  offset,
  defaults,
  passageProgress,
  revisionQueue,
  dueCards,
  schedules,
} from "../features/goals/model.ts";
import { differences } from "../features/hafazan/compare/differences.ts";
const start = today(empty, "2026-12-31");
const passage = { chapter: 94, first: 5, last: 6 };
const plan = { ...defaults, passage };
test("Each pace caps at level five, never promotes early and spans year boundaries", () => {
  for (const pace of Object.keys(schedules)) {
    let j = start;
    for (let i = 1; i <= 6; i++) {
      j = grade(j, "94:5", true, pace);
      const level = Math.min(i, 5);
      const expected = offset(j.day, schedules[pace][level]);
      assert.deepEqual(j.cards["94:5"], { level, due: expected });
      assert.deepEqual(grade(j, "94:5", true, pace).cards, j.cards);
      j = today(j, expected);
    }
  }
});
test("Assisted recall is due tomorrow, not counted as remembered or unseen", () => {
  const j = grade(start, "94:5", "help", "extended");
  assert.deepEqual(j.cards["94:5"], { level: 0, due: "2027-01-01" });
  assert.deepEqual(dueCards(j), []);
  assert.equal(passageProgress(j, passage).ready, 0);
  assert.equal(passageProgress(j, passage).assisted, 1);
  assert.equal(passageProgress(j, passage).fresh, 1);
  assert.deepEqual(revisionQueue(j, plan), ["94:6"]);
  assert.deepEqual(revisionQueue(today(j, "2027-01-01"), plan), [
    "94:5",
    "94:6",
  ]);
});
test("Review older cards before a new passage, allow retries at goal and keep unique counts", () => {
  let j = today(grade(start, "1:7", false), "2027-01-01");
  assert.deepEqual(revisionQueue(j, plan), ["1:7", "94:5"]);
  j = grade(grade(j, "1:7", true), "94:5", false);
  assert.deepEqual(revisionQueue(j, plan), ["94:5"]);
  j = grade(j, "94:5", true);
  assert.deepEqual(revisionQueue(j, plan), []);
  assert.deepEqual(j.recall, ["1:7", "94:5"]);
  assert.deepEqual(revisionQueue(j, { ...plan, recall: 0 }), ["94:6"]);
});
test("Whole-word alignment ignores vowel marks and identifies repeated, changed and inserted words", () => {
  assert.deepEqual(
    differences(
      ["فَإِنَّ", "مَعَ", "ٱلۡعُسۡرِ", "يُسۡرًا"],
      ["إِنَّ", "مَعَ", "ٱلۡعُسۡرِ", "يُسۡرࣰا"],
    ),
    [
      [true, false, false, false],
      [true, false, false, false],
    ],
  );
  assert.deepEqual(differences(["مَا", "مَا", "فِي"], ["مَا", "فِي"]), [
    [false, true, false],
    [false, false],
  ]);
  assert.deepEqual(differences(["مَا", "فِي"], ["مَا", "هُوَ", "فِي"]), [
    [false, false],
    [false, true, false],
  ]);
  assert.deepEqual(differences(["قُلْ"], ["قُلۡ"]), [[false], [false]]);
});
import { closestWording } from "../features/hafazan/compare/differences.ts";
test("Find a close phrase without recommending an exact repeat or unrelated ayah", () => {
  const source = ["فَإِنَّ", "مَعَ", "ٱلۡعُسۡرِ", "يُسۡرًا"];
  const close = ["إِنَّ", ...source.slice(1)];
  const unrelated = ["قُلۡ", "هُوَ", "ٱللَّهُ", "أَحَدٌ"];
  assert.equal(closestWording([source, source, unrelated, close], 0), 3);
  assert.equal(closestWording([source, source, unrelated], 0), undefined);
  assert.equal(closestWording([close, source], 1), 0);
});
