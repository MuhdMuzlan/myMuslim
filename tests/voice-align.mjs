import test from "node:test";
import assert from "node:assert/strict";
import {
  retryFromGap,
  skipCurrentWord,
  isWordMatch,
  alignSegment,
  normalizeArabic,
  tokenizeArabic,
  wordSimilarity,
  dedupeOverlap,
  createAlignment,
  applySpokenWords,
} from "../features/voice/align.ts";

const fatihah1 = [
  { position: 1, text: "بِسْمِ" },
  { position: 2, text: "ٱللَّهِ" },
  { position: 3, text: "ٱلرَّحْمَـٰنِ" },
  { position: 4, text: "ٱلرَّحِيمِ" },
];

test("normalizeArabic strips tashkeel and maps Uthmani variants to Imlaei", () => {
  assert.equal(normalizeArabic("ٱلرَّحْمَـٰنِ"), normalizeArabic("الرحمان"));
  assert.equal(normalizeArabic("ٱلصَّلَوٰةَ"), normalizeArabic("الصلاة"));
  assert.equal(normalizeArabic("ٱلسَّمَـٰوَٰتِ"), normalizeArabic("السماوات"));
  assert.equal(normalizeArabic("مَـٰلِكِ"), normalizeArabic("مالك"));
  assert.equal(normalizeArabic("بِسْمِ"), "بسم");
});

test("short words do not falsely match unrelated short words", () => {
  assert.ok(wordSimilarity("في", "من") < 0.5);
  assert.ok(wordSimilarity("لا", "ما") < 0.6);
  assert.equal(wordSimilarity("الله", "الله"), 1);
});

test("applySpokenWords tracks exact follow-along and marks completed", () => {
  const s0 = createAlignment(fatihah1);
  assert.equal(s0.words[0].status, "active");
  const s1 = applySpokenWords(s0, ["بسم", "الله"]);
  assert.equal(s1.cursor, 2);
  assert.equal(s1.words[0].status, "matched");
  assert.equal(s1.words[1].status, "matched");
  assert.equal(s1.words[2].status, "active");
  const s2 = applySpokenWords(s1, ["الرحمان", "الرحيم"]);
  assert.equal(s2.completed, true);
  assert.equal(s2.mistakes, 0);
  assert.equal(s2.matched, 4);
});

test("applySpokenWords flags skipped words and mistakes, and allows recovery", () => {
  const s0 = createAlignment(fatihah1);
  const s1 = applySpokenWords(s0, ["بسم", "الرحمن"]);
  assert.equal(s1.words[1].status, "skipped");
  assert.equal(s1.words[2].status, "matched");
  assert.equal(s1.mistakes, 1);

  const m0 = createAlignment(fatihah1);
  const m1 = applySpokenWords(m0, ["بسم", "العالمين"]);
  assert.equal(m1.words[1].status, "mistake");
  assert.equal(m1.lastMistake?.spoken, "العالمين");
  const m2 = applySpokenWords(m1, ["الله"]);
  assert.equal(m2.words[1].status, "corrected");
  assert.equal(m2.cursor, 2);
});

test("dedupeOverlap removes repeated boundary tokens from chunk restarts", () => {
  assert.deepEqual(
    dedupeOverlap(["بسم", "الله", "الرحمن"], ["الله", "الرحمن", "الرحيم"]),
    ["الرحيم"],
  );
  assert.deepEqual(dedupeOverlap(["بسم"], ["الله"]), ["الله"]);
  assert.deepEqual(tokenizeArabic("123 hello بِسْمِ ٱللَّهِ!"), [
    "بسم",
    "الله",
  ]);
});

test("Arabic normalization preserves distinct words and handles split Ya Ayyuha", () => {
  assert.equal(normalizeArabic("هَـٰٓؤُلَآءِ"), normalizeArabic("هؤلاء"));
  assert.notEqual(normalizeArabic("ماء"), normalizeArabic("ما"));
  assert.notEqual(normalizeArabic("كتب"), normalizeArabic("كتاب"));

  const ayah = [
    { position: 1, text: "يَـٰٓأَيُّهَا" },
    { position: 2, text: "ٱلنَّاسُ" },
  ];
  const s0 = createAlignment(ayah);
  const s1 = applySpokenWords(s0, ["يا", "أيها", "الناس"]);
  assert.equal(s1.completed, true);
  assert.equal(s1.mistakes, 0);
});

test("near matches, missing prefixes and swapped consonants need review", () => {
  for (const [actual, expected] of [
    ["الظالمين", "العالمين"],
    ["الحمد", "الصمد"],
    ["الله", "والله"],
    ["قال", "فقال"],
  ]) {
    assert.equal(isWordMatch(actual, expected), false);
    const result = applySpokenWords(
      createAlignment([{ position: 1, text: expected }]),
      [actual],
    );
    assert.equal(result.matched, 0);
    assert.equal(result.completed, false);
  }
});

test("skipping all words stays uncredited and retry returns to the first gap", () => {
  let s = createAlignment(fatihah1);
  for (const _ of fatihah1) s = skipCurrentWord(s);
  assert.equal(s.completed, false);
  assert.equal(s.needsReview, true);
  assert.equal(retryFromGap(s).cursor, 0);
});

test("missing middle word holds progression until ordered retry", () => {
  const result = applySpokenWords(createAlignment(fatihah1), [
    "بسم",
    "الله",
    "الرحيم",
  ]);
  assert.equal(result.completed, false);
  assert.equal(result.needsReview, true);
  const retry = retryFromGap(result);
  assert.equal(retry.matched, 2);
  assert.equal(retry.cursor, 2);
  assert.equal(applySpokenWords(retry, ["الرحمن", "الرحيم"]).completed, true);
});

test("interim speech never earns credit or reveals a hidden word", () => {
  const preview = applySpokenWords(
    createAlignment(fatihah1),
    [],
    ["بسم", "الله", "الرحمن", "الرحيم"],
  );
  assert.equal(preview.matched, 0);
  assert.equal(preview.completed, false);
  assert.equal(preview.cursor, 0);
  assert.equal(preview.words[0].status, "hearing");
  assert.equal(applySpokenWords(preview, ["بسم"]).words[1].status, "active");
});

test("a true repeated word survives separate results, an echo cannot skip forward", () => {
  const s = createAlignment(
    ["قل", "قل", "هو", "قل"].map((text, i) => ({ text, position: i + 1 })),
  );
  const first = applySpokenWords(s, ["قل"]);
  const second = applySpokenWords(first, ["قل"]);
  assert.equal(second.cursor, 2);
  assert.equal(applySpokenWords(second, ["قل"]).cursor, 2);
  assert.equal(applySpokenWords(second, ["هو", "قل"]).completed, true);
});

test("out-of-order words cannot fill a gap retroactively", () => {
  const result = applySpokenWords(createAlignment(fatihah1), [
    "بسم",
    "الرحمن",
    "الله",
    "الرحيم",
  ]);
  assert.equal(result.completed, false);
  assert.equal(result.needsReview, true);
});

test("an uninterrupted transcript keeps the beginning of the following ayah", () => {
  const { state, remaining } = alignSegment(
    createAlignment(fatihah1),
    tokenizeArabic("بسم الله الرحمن الرحيم الحمد لله"),
  );
  assert.equal(state.completed, true);
  assert.deepEqual(remaining, ["الحمد", "لله"]);
});
test("a compound word can straddle finalized speech events", () => {
  const s = createAlignment([{ position: 1, text: "يَـٰٓأَيُّهَا" }]);
  assert.equal(
    applySpokenWords(applySpokenWords(s, ["يا"]), ["أيها"]).completed,
    true,
  );
});
