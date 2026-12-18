import { test } from "node:test";
import assert from "node:assert/strict";
import { alerts, malaysia } from "../scripts/schedule.mjs";
const now = new Date("2026-12-17T16:01:00Z");
const data = {
  goals: [
    { id: "a", time: "00:01" },
    { id: "b", time: "00:00", done: "2026-12-18" },
  ],
  events: [{ id: "c", start: "2026-12-18T00:16" }],
};
test("Malaysia midnight, completed goals, event lead time", () => {
  assert.equal(malaysia(now), "2026-12-18T00:01");
  assert.deepEqual(
    alerts({}, data, [], now).map((x) => x[1]),
    ["goal", "event"],
  );
});
test("Quiet hours wrap midnight", () =>
  assert.deepEqual(
    alerts({ quiet_start: "22:00", quiet_end: "06:00" }, data, [], now),
    [],
  ));
test("Prayer alerts skip sunrise and respect opt-in", () => {
  const days = [{ date: "2026-12-18", times: ["05:59", "07:10"] }];
  const at = (t) => new Date("2026-12-18T" + t + ":00+08:00");
  assert.equal(alerts({ prayers: true }, {}, days, at("05:59")).length, 1);
  assert.equal(alerts({ prayers: true }, {}, days, at("07:10")).length, 0);
  assert.equal(alerts({ prayers: false }, {}, days, at("05:59")).length, 0);
});

test("Catch-up never sends a muted prayer or reminder after quiet hours",()=>{
 const days=[{date:"2026-12-18",times:["05:59"]}];
 const goals=[{id:"early",time:"05:58"},{id:"now",time:"06:00"}];
 for (const quiet_start of ["22:00","05:00"])assert.deepEqual(alerts({prayers:true,quiet_start,quiet_end:"06:00"},{goals},days,new Date("2026-12-18T06:00:00+08:00")),[["goal-2026-12-18-now","goal"]]);
});
