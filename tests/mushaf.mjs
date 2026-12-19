import test from "node:test";
import assert from "node:assert/strict";
import { pageOf, startOf, count } from "../features/mushaf/pages.ts";
import data from "../lib/quran-data.json" with { type: "json" };
import ranges from "../features/family-circle/ranges.json" with { type: "json" };

test("604 consecutive Mushaf pages cover all 6,236 ayat", () => {
  assert.equal(count, 604);
  let previous = 0;
  let total = 0;
  for (const { id, verseCount } of data.chapterCatalog) {
    for (let verse = 1; verse <= verseCount; verse++) {
      const page = pageOf(id, verse);
      if (page !== previous) {
        assert.equal(page, previous + 1);
        assert.deepEqual(startOf(page), { chapter: id, verse });
      }
      previous = page;
      total++;
    }
  }
  assert.equal(total, 6236);
  assert.equal(previous, 604);
  assert.equal(pageOf(67, 1), 562);
  assert.equal(pageOf(114, 6), 604);
});

test("Juz jumps include starts within a page", () => {
  assert.deepEqual(
    ranges.map(({ first }) => pageOf(first.chapter, first.verse)),
    [
      1, 22, 42, 62, 82, 102, 121, 142, 162, 182, 201, 222, 242, 262, 282, 302,
      322, 342, 362, 382, 402, 422, 442, 462, 482, 502, 522, 542, 562, 582,
    ],
  );
});
