import test from "node:test";
import assert from "node:assert/strict";
import {
  dailyRevision,mastery,grade,
  empty,
  today,
  offset,
  defaults,
  passageProgress,
  revisionQueue,
  dueCards,
  schedules,
} from "../features/goals/model.ts";
import { differences,makeQuiz } from "../features/hafazan/compare/differences.ts";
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

test("Daily suggestions continue through the opening surah, respect review-only and cap new material",()=>{
 assert.deepEqual(dailyRevision(start,defaults).ids,["1:1","1:2"]);
 const j=grade(start,"1:1",true);
 assert.deepEqual(dailyRevision(j,defaults).ids,["1:2"]);
 assert.deepEqual(dailyRevision(j,{...defaults,reviewsOnly:true}).ids,[]);
 assert.deepEqual(dailyRevision(start,{...defaults,newPerSession:1}).ids,["1:1"]);
 assert.deepEqual(dailyRevision(start,{...defaults,recall:0,sessionMinutes:3}).ids,["1:1","1:2"]);
});
test("Short sessions prioritise retries, then due work, without duplicating the daily count",()=>{
 let j=grade(start,"94:5",true);
 j=grade(today(j,"2027-01-01"),"94:6",false);
 const q=dailyRevision(j,{...defaults,recall:5,sessionMinutes:3});
 assert.deepEqual(q.ids,["94:6","94:5"]);
 assert.deepEqual([q.difficult,q.reviews,q.fresh,q.minutes],[1,1,0,2]);
 assert.deepEqual(dailyRevision(j,{...plan,recall:1}).ids,["94:6"]);
 assert.deepEqual(dailyRevision(grade(j,"94:6",true),{...plan,recall:1}).ids,["94:5"]);
});
test("The map distinguishes every stage and prioritises due dates",()=>{
 let j=start;
 assert.equal(mastery(j,"1:1"),"unseen");
 j=grade(j,"1:1","help");assert.equal(mastery(j,"1:1"),"learning");
 for(let i=1;i<=3;i++){
 j=today(j,j.cards["1:1"].due);
 assert.equal(mastery(j,"1:1"),"due");
 j=grade(j,"1:1",true);
 assert.equal(mastery(j,"1:1"),i===3?"consistent":"recalled");
 }
});
test("Mutasyabihat rounds deduplicate reversed pairs and keep references intact",()=>{
 const pairs=[["94:5","94:6","label"],["94:6","94:5"],["2:58","7:161"]];
 const q=makeQuiz(pairs,()=>.8);
 assert.equal(q.length,2);
 assert.ok(q.every(item=>item.answer===1&&item.pair.length===2));
 assert.equal(pairs[0].length,3);
});
