import { test } from "node:test";
import assert from "node:assert/strict";
import { upcoming, entry } from "../features/prayer-times/schedule.ts";
const date = "2026-12-18";
const days = [
  { date, times: ["05:59", "07:10", "13:12", "16:35", "19:10", "20:24"] },
  { date: "2026-12-19", times: ["06:00"] },
];
test("Today’s next prayer omits sunrise and rolls into tomorrow", () => {
  assert.equal(upcoming(days, date, "05:58").remaining, 1);
  assert.equal(upcoming(days, date, "05:59").name, "Zohor");
  assert.equal(upcoming(days, date, "16:34").name, "Asar");
  assert.deepEqual(upcoming(days, date, "23:59"), {
    index: -1,
    name: "Subuh",
    at: "06:00",
    remaining: 361,
  });
});
test("Never reuse times from another day or guess tomorrow", () => {
  assert.equal(upcoming([], date, "05:30"), undefined);
  assert.equal(upcoming(days.slice(0, 1), date, "20:24"), undefined);
  assert.equal(upcoming(days, "2026-12-17", "05:58"), undefined);
});
test("Existing prayer logs and optional congregation details", () => {
  assert.equal(entry(0), null);
  assert.equal(entry(1).timing, "onTime");
  assert.equal(entry(2).jemaah, true);
  assert.equal(entry(3).timing, "qada");
  assert.deepEqual(entry({ timing: "onTime", jemaah: true }), {
    timing: "onTime",
    jemaah: true,
  });
});
