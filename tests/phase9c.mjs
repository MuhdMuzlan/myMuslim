import test from "node:test";
import assert from "node:assert/strict";
import { sequence, clock } from "../features/audio/playback.ts";
import { rateWord, loadCards } from "../features/reader/vocabulary/model.ts";
const timings = [1, 2, 3].map((verse) => ({
  verse,
  start: verse * 4,
  end: verse * 4 + 4,
}));
test("Each ayah repeats before the next", () =>
  assert.deepEqual(
    sequence(timings, 2, 3, 3, true).map((t) => t.verse),
    [2, 2, 2, 3, 3, 3],
  ));
test("A repeated passage runs from the first start to the last end", () =>
  assert.deepEqual(
    sequence(timings, 1, 2, 2, false).map((t) => [t.start, t.end, t.pass]),
    [
      [4, 12, 1],
      [4, 12, 2],
    ],
  ));
test("Reject incomplete timings and impossible ranges", () => {
  for (const args of [
    [2, 1, 1],
    [1, 4, 1],
    [1, 2, 0],
    [1, 3, 11],
  ])
    assert.throws(() => sequence(timings, ...args, true));
  assert.throws(() => sequence([timings[1]], 1, 2, 1, false));
  assert.equal(clock(123.8), "2:03");
});
test("Saved words persist and return on schedule or immediately after a miss", () => {
  const card = {
    id: "1:1:1",
    arabic: "word",
    roman: "a",
    meaning: "b",
    level: 0,
    due: 0,
  };
  assert.deepEqual(loadCards(JSON.stringify([card, null, {}])), [card]);
  let next = card;
  for (const days of [1, 3, 7, 14, 30, 30]) {
    next = rateWord(next, true, 100);
    assert.equal(next.due, 100 + days * 86400000);
  }
  assert.equal(rateWord(next, false, 250).due, 250);
});

test("Practice indicators retain the chosen range and reject reversed timing data", () => {
  const plan = sequence(timings, 1, 3, 2, false);
  assert.equal(plan[1].last, 3);
  assert.equal(sequence(timings, 1, 3, 2, true)[0].last, 1);
  assert.throws(() =>
    sequence([timings[0], { verse: 2, start: 0, end: 1 }], 1, 2, 1, false),
  );
});
