import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_PHONE_LOCK,
  addMinutesToTime,
  describeLockTarget,
  matchLockTrigger,
  nextLockSchedule,
  nextPositionAfterPassage,
  normalizePhoneLock,
  resolveLockPassage,
  resolveScheduleTime,
  toAndroidAlarmPayload,
} from "../features/phone-lock/model.ts";

test("normalizePhoneLock clamps invalid targets, sanitizes emergency number, and deduplicates schedule ids", () => {
  const clean = normalizePhoneLock({
    enabled: true,
    target: {
      unit: "ayat",
      count: 99,
      source: "surah",
      chapter: 999,
      verse: 999,
    },
    schedules: [
      {
        id: "dup",
        label: "One",
        enabled: true,
        kind: "time",
        time: "99:99",
        days: [1, 1, 9, -1],
      },
      {
        id: "dup",
        label: "Two",
        enabled: true,
        kind: "prayer",
        time: "06:00",
        prayer: "subuh",
        offsetMinutes: 120,
        days: [],
      },
    ],
    emergencyNumber: "tel: 999-abc!",
  });

  assert.equal(clean.enabled, true);
  assert.equal(clean.target.count, 20);
  assert.equal(clean.target.chapter, 1);
  assert.equal(clean.target.verse, 1);
  assert.equal(clean.emergencyNumber, "999");
  assert.equal(clean.schedules.length, 2);
  assert.notEqual(clean.schedules[0].id, clean.schedules[1].id);
  assert.equal(clean.schedules[0].time, "07:00");
  assert.deepEqual(clean.schedules[0].days, [1]);
  assert.equal(clean.schedules[1].offsetMinutes, 60);
  assert.equal(clean.schedules[1].days.length, 7);
});

test("resolveLockPassage spans surah boundaries cleanly in ayat mode", () => {
  const passage = resolveLockPassage(
    { unit: "ayat", count: 4, source: "progress", chapter: 1, verse: 1 },
    { chapter: 1, verse: 6 },
  );
  assert.deepEqual(passage.refs, [
    { chapter: 1, verse: 6 },
    { chapter: 1, verse: 7 },
    { chapter: 2, verse: 1 },
    { chapter: 2, verse: 2 },
  ]);
  assert.deepEqual(nextPositionAfterPassage(passage.refs), {
    chapter: 2,
    verse: 3,
  });
});

test("resolveLockPassage wraps cleanly from An-Nas 114:6 back to Al-Fatihah 1:1", () => {
  const passage = resolveLockPassage(
    { unit: "ayat", count: 3, source: "progress", chapter: 1, verse: 1 },
    { chapter: 114, verse: 5 },
  );
  assert.deepEqual(passage.refs, [
    { chapter: 114, verse: 5 },
    { chapter: 114, verse: 6 },
    { chapter: 1, verse: 1 },
  ]);
});

test("resolveLockPassage resolves exact Madani Mushaf pages including Page 1, Page 2, and final Page 604", () => {
  const page1 = resolveLockPassage(
    { unit: "page", count: 1, source: "surah", chapter: 1, verse: 1 },
    { chapter: 2, verse: 10 },
  );
  assert.equal(page1.startPage, 1);
  assert.equal(page1.endPage, 1);
  assert.equal(page1.refs.length, 7);
  assert.deepEqual(page1.refs[0], { chapter: 1, verse: 1 });
  assert.deepEqual(page1.refs[6], { chapter: 1, verse: 7 });
  assert.deepEqual(nextPositionAfterPassage(page1.refs), {
    chapter: 2,
    verse: 1,
  });

  const page2 = resolveLockPassage(
    { unit: "page", count: 1, source: "progress", chapter: 1, verse: 1 },
    { chapter: 2, verse: 3 },
  );
  assert.equal(page2.startPage, 2);
  assert.equal(page2.refs.length, 5);
  assert.deepEqual(page2.refs[0], { chapter: 2, verse: 1 });
  assert.deepEqual(page2.refs[4], { chapter: 2, verse: 5 });

  const page604 = resolveLockPassage(
    { unit: "page", count: 1, source: "progress", chapter: 1, verse: 1 },
    { chapter: 114, verse: 1 },
  );
  assert.equal(page604.startPage, 604);
  assert.equal(page604.endPage, 604);
  assert.deepEqual(page604.refs[0], { chapter: 112, verse: 1 });
  assert.deepEqual(page604.refs[page604.refs.length - 1], {
    chapter: 114,
    verse: 6,
  });
});

test("addMinutesToTime and resolveScheduleTime handle prayer offsets across midnight", () => {
  assert.equal(addMinutesToTime("23:50", 20), "00:10");
  assert.equal(
    resolveScheduleTime(
      {
        id: "after-isyak",
        label: "After Isyak",
        enabled: true,
        kind: "prayer",
        time: "20:30",
        prayer: "isyak",
        offsetMinutes: 15,
        days: [0, 1, 2, 3, 4, 5, 6],
      },
      { isyak: "20:25" },
    ),
    "20:40",
  );
  assert.equal(
    resolveScheduleTime(
      {
        id: "missing-area",
        label: "After Subuh",
        enabled: true,
        kind: "prayer",
        time: "06:00",
        prayer: "subuh",
        offsetMinutes: 5,
        days: [0, 1, 2, 3, 4, 5, 6],
      },
      {},
    ),
    null,
  );
});

test("matchLockTrigger respects master toggle, weekday mask, and prayer-time triggers", () => {
  const settings = normalizePhoneLock({
    ...DEFAULT_PHONE_LOCK,
    enabled: true,
    schedules: [
      {
        id: "mon-morning",
        label: "Monday Quran",
        enabled: true,
        kind: "time",
        time: "07:15",
        days: [1],
      },
      {
        id: "after-maghrib",
        label: "After Maghrib",
        enabled: true,
        kind: "prayer",
        time: "19:30",
        prayer: "maghrib",
        offsetMinutes: 10,
        days: [6],
      },
    ],
  });

  // Saturday 2026-12-19 07:15 (day=6) should NOT trigger Monday schedule
  const satMorning = new Date(2026, 11, 19, 7, 15, 0);
  assert.equal(matchLockTrigger(settings, satMorning, { maghrib: "19:10" }), null);

  // Monday 2026-12-21 07:15 (day=1) triggers Monday schedule
  const monMorning = new Date(2026, 11, 21, 7, 15, 0);
  const monMatch = matchLockTrigger(settings, monMorning, { maghrib: "19:10" });
  assert.equal(monMatch?.scheduleId, "mon-morning");
  assert.equal(monMatch?.time, "07:15");

  // Saturday 19:20 triggers Maghrib (19:10) + 10 min
  const satMaghrib = new Date(2026, 11, 19, 19, 20, 0);
  const magMatch = matchLockTrigger(settings, satMaghrib, { maghrib: "19:10" });
  assert.equal(magMatch?.scheduleId, "after-maghrib");
  assert.equal(magMatch?.time, "19:20");

  // Disabled master switch never triggers
  assert.equal(
    matchLockTrigger({ ...settings, enabled: false }, monMorning, {
      maghrib: "19:10",
    }),
    null,
  );
});

test("nextLockSchedule and toAndroidAlarmPayload return accurate next event and Android payload", () => {
  const settings = normalizePhoneLock({
    enabled: true,
    target: { unit: "ayat", count: 5, source: "progress", chapter: 1, verse: 1 },
    schedules: [
      {
        id: "morning",
        label: "Morning",
        enabled: true,
        kind: "time",
        time: "07:00",
        days: [0, 1, 2, 3, 4, 5, 6],
      },
      {
        id: "night",
        label: "Night",
        enabled: true,
        kind: "time",
        time: "22:30",
        days: [6],
      },
    ],
    emergencyNumber: "999",
  });

  const satAfternoon = new Date(2026, 11, 19, 15, 0, 0);
  const next = nextLockSchedule(settings, satAfternoon, {});
  assert.equal(next?.scheduleId, "night");
  assert.equal(next?.time, "22:30");
  assert.equal(next?.dayOffset, 0);

  const payload = toAndroidAlarmPayload(settings, {});
  assert.equal(payload.length, 2);
  assert.deepEqual(payload[0], {
    id: "morning",
    label: "Morning",
    hour: 7,
    minute: 0,
    days: [0, 1, 2, 3, 4, 5, 6],
  });

  const desc = describeLockTarget(settings.target, { chapter: 1, verse: 1 });
  assert.match(desc, /5 ayat from Al-Fatihah 1:1/);
});
