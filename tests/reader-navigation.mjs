import test from "node:test";
import assert from "node:assert/strict";
import {
  adjacent,
  destination,
  juzOf,
  limits,
} from "../features/reader/navigation/passage.ts";
import ranges from "../features/family-circle/ranges.json" with { type: "json" };
import { startOf, count } from "../features/mushaf/pages.ts";
import data from "../lib/quran-data.json" with { type: "json" };

const chapters = data.chapterCatalog;
const first = { chapter: 1, verse: 1 };
test("Jump accepts Arabic and Latin digits and rejects impossible destinations", () => {
  assert.deepEqual(destination("Ayah", "٧", first, 7), {
    chapter: 1,
    verse: 7,
  });
  assert.deepEqual(destination("Juz", "۳۰", first, 7), ranges[29].first);
  for (const bad of ["", "0", "-1", "7.5", "8", "1e0", "4a"])
    assert.equal(destination("Ayah", bad, first, 7), null);
  assert.equal(destination("Page", "605", first, 7), null);
  assert.equal(destination("Juz", "31", first, 7), null);
});
test("Every page jump matches the Mushaf", () => {
  for (let page = 1; page <= count; page++)
    assert.deepEqual(
      destination("Page", String(page), first, 7),
      startOf(page),
    );
});
test("Previous and next ayah cross surahs and stop at Quran boundaries", () => {
  assert.equal(adjacent(first, -1, chapters), null);
  assert.equal(adjacent({ chapter: 114, verse: 6 }, 1, chapters), null);
  for (let chapter = 1; chapter < 114; chapter++) {
    const last = { chapter, verse: chapters[chapter - 1].verseCount };
    const next = { chapter: chapter + 1, verse: 1 };
    assert.deepEqual(adjacent(last, 1, chapters), next);
    assert.deepEqual(adjacent(next, -1, chapters), last);
  }
});
test("All 30 family assignments constrain page jumps and adjacent ayat", () => {
  ranges.forEach(({ first, last }, i) => {
    const juz = i + 1;
    assert.equal(juzOf(first), juz);
    assert.equal(juzOf(last), juz);
    assert.equal(adjacent(first, -1, chapters, juz), null);
    assert.equal(adjacent(last, 1, chapters, juz), null);
    const [min, max] = limits("Page", first, 7, juz);
    for (let page = min; page <= max; page++)
      assert.equal(
        juzOf(destination("Page", String(page), first, 7, juz)),
        juz,
      );
    assert.equal(destination("Page", String(max + 1), first, 7, juz), null);
    assert.equal(
      destination("Ayah", String(first.verse - 1), first, 286, juz),
      null,
    );
    assert.equal(
      destination("Ayah", String(last.verse + 1), last, 286, juz),
      null,
    );
  });
});
