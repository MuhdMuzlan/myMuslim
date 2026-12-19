import test from "node:test";
import assert from "node:assert/strict";
import { parseRules, studyData } from "../features/reader/study/data.ts";

test("Tajwid handles nested annotation, preserving text and the parent rule", () => {
  const pieces = parseRules(
    "صِر<rule class=madda_normal><rule class=custom-alef-maksora>ٰ</rule></rule>طَ",
  );
  assert.equal(pieces.map((p) => p.text).join(""), "صِرٰطَ");
  assert.deepEqual(
    pieces.map((p) => p.rule),
    [undefined, "madda_normal", undefined],
  );
});

test("Unexpected or damaged markup falls back to the plain Uthmani word", () => {
  for (const input of [
    "<img src=x>",
    "<rule class=unknown>ا</rule>",
    "<rule class=ikhafa>ا",
    "</rule>",
    "فۡتَرَ&gt;ٮٰهُ‌ۚ",
  ]) {
    assert.deepEqual(parseRules(input), []);
  }
});

const word = {
  char_type_name: "word",
  position: 1,
  text_uthmani: "بِسْمِ",
  text_uthmani_tajweed: "بِسۡمِ",
  audio_url: "wbw/001_001_001.mp3",
  translation: { language_name: "english", text: "In (the) name" },
  transliteration: { text: "bis'mi" },
};
const payload = (value) => ({
  verses: [{ verse_key: "1:1", words: [value, { char_type_name: "end" }] }],
});
test("Word study excludes end markers and keeps the provider's audio and meaning together", () => {
  const [words] = studyData(payload(word), 1, 1);
  assert.equal(words.length, 1);
  assert.equal(
    words[0].audio,
    "https://audio.qurancdn.com/wbw/001_001_001.mp3",
  );
  assert.equal(words[0].meaning, word.translation.text);
  assert.equal(words[0].roman, word.transliteration.text);
  for (const audio_url of ["", null, "https://other.example/track.mp3"]) {
    assert.equal(
      studyData(payload({ ...word, audio_url }), 1, 1)[0][0].audio,
      null,
    );
  }
});
test("Refuse a wrong chapter, partial response, shifted word or mislabelled gloss", () => {
  assert.throws(() => studyData(payload(word), 2, 1));
  assert.throws(() => studyData(payload(word), 1, 7));
  assert.throws(() => studyData(payload({ ...word, position: 3 }), 1, 1));
  assert.throws(() =>
    studyData(
      payload({ ...word, translation: { language_name: "indonesian" } }),
      1,
      1,
    ),
  );
});
