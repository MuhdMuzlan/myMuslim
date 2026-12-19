import { test } from "node:test";
import assert from "node:assert/strict";
import { alerts, malaysia } from "../scripts/schedule.mjs";

const now = new Date("2026-12-17T16:01:00Z");

test("Malaysia midnight formatting", () => {
  assert.equal(malaysia(now), "2026-12-18T00:01");
});

test("Quiet hours wrap midnight", () => {
  const days = [{ date: "2026-12-18", times: ["00:01", "07:10", "13:12", "16:33", "19:08", "20:22"] }];
  assert.deepEqual(
    alerts({ prayers: true, quiet_start: "22:00", quiet_end: "06:00" }, {}, days, now),
    [],
  );
});

test("Prayer alerts skip Syuruk, respect opt-in and myMuslim:adzan settings", () => {
  const days = [
    {
      date: "2026-12-18",
      times: ["05:59", "07:10", "13:12", "16:33", "19:08", "20:22"],
    },
  ];
  const at = (t) => new Date("2026-12-18T" + t + ":00+08:00");

  const subuh = alerts({ prayers: true }, {}, days, at("05:59"));
  assert.equal(subuh.length, 1);
  assert.equal(subuh[0][1], "prayer");
  assert.deepEqual(subuh[0][2], { prayer: "Subuh", time: "05:59", lead: 0 });

  assert.equal(alerts({ prayers: true }, {}, days, at("07:10")).length, 0);
  assert.equal(alerts({ prayers: false }, {}, days, at("05:59")).length, 0);

  // Per-prayer opt-out and leadMinutes
  const adzan = {
    enabled: true,
    prayers: { subuh: false, zohor: true, asar: true, maghrib: true, isyak: true },
    leadMinutes: 5,
  };
  assert.equal(alerts({ prayers: true }, { adzan }, days, at("05:54")).length, 0);
  const asarLead = alerts({ prayers: true }, { adzan }, days, at("16:28"));
  assert.equal(asarLead.length, 1);
  assert.deepEqual(asarLead[0][2], { prayer: "Asar", time: "16:33", lead: 5 });
});

test("Catch-up never sends a muted prayer after quiet hours", () => {
  const days = [
    {
      date: "2026-12-18",
      times: ["05:59", "07:10", "13:12", "16:33", "19:08", "20:22"],
    },
  ];
  for (const quiet_start of ["22:00", "05:00"]) {
    assert.deepEqual(
      alerts(
        { prayers: true, quiet_start, quiet_end: "06:00" },
        {},
        days,
        new Date("2026-12-18T06:00:00+08:00"),
      ),
      [],
    );
  }
});
