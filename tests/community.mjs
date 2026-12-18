import test from "node:test";
import assert from "node:assert/strict";
import ranges from "../features/family-circle/ranges.json" with { type: "json" };
import quran from "../lib/quran-data.json" with { type: "json" };
test("All 30 juz cover the entire local Quran without missing or duplicate ayat", () => {
  let index = 0;
  function number(p) {
    const chapter = quran.chapterCatalog[p.chapter - 1];
    assert.ok(chapter && p.verse > 0 && p.verse <= chapter.verseCount);
    return quran.chapterCatalog
      .slice(0, p.chapter - 1)
      .reduce((sum, c) => sum + c.verseCount, p.verse);
  }
  assert.equal(ranges.length, 30);
  for (const { first, last } of ranges) {
    assert.equal(number(first), index + 1);
    assert.ok(number(last) >= number(first));
    index = number(last);
  }
  assert.equal(index, 6236);
  assert.deepEqual(ranges[1], {
    first: { chapter: 2, verse: 142 },
    last: { chapter: 2, verse: 252 },
  });
});
