import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_ADZAN,
  subtractMinutes,
  matchAdzanTrigger,
} from "../features/adzan/model.ts";

const sampleDays = [
  {
    date: "2026-12-19",
    times: ["05:55", "07:08", "13:12", "16:33", "19:08", "20:22"],
  },
];

test("subtractMinutes crosses hour and midnight boundaries safely", () => {
  assert.equal(subtractMinutes("06:02", 5), "05:57");
  assert.equal(subtractMinutes("13:00", 10), "12:50");
  assert.equal(subtractMinutes("00:03", 5), "23:58");
});

test("matchAdzanTrigger excludes Syuruk and respects per-prayer toggles, lead time and quiet hours", () => {
  assert.equal(
    matchAdzanTrigger(DEFAULT_ADZAN, sampleDays, "2026-12-19", "07:08"),
    null,
  );
  const exact = matchAdzanTrigger(
    DEFAULT_ADZAN,
    sampleDays,
    "2026-12-19",
    "16:33",
  );
  assert.equal(exact?.prayer, "Asar");
  assert.equal(exact?.prayerTime, "16:33");

  const lead = matchAdzanTrigger(
    { ...DEFAULT_ADZAN, leadMinutes: 5 },
    sampleDays,
    "2026-12-19",
    "16:28",
  );
  assert.equal(lead?.prayer, "Asar");
  assert.equal(lead?.leadMinutes, 5);

  const disabled = matchAdzanTrigger(
    { ...DEFAULT_ADZAN, prayers: { ...DEFAULT_ADZAN.prayers, asar: false } },
    sampleDays,
    "2026-12-19",
    "16:33",
  );
  assert.equal(disabled, null);

  const quieted = matchAdzanTrigger(
    DEFAULT_ADZAN,
    sampleDays,
    "2026-12-19",
    "05:55",
    (t) => t >= "22:00" || t < "06:00",
  );
  assert.equal(quieted, null);
});
