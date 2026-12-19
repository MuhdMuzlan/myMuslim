import test from "node:test";
import assert from "node:assert/strict";
import { calendar } from "../lib/calendar.ts";

const origin = process.env.APP_URL || "http://localhost:3217";
for (const path of [
  "/",
  "/read",
  "/mushaf",
  "/audio",
  "/hafazan",
  "/family-hafazan",
  "/learn",
  "/studio",
  "/prayer-times",
  "/sw.js",
  "/manifest.webmanifest",
]) {
  test(path, async () => {
    const response = await fetch(origin + path);
    assert.equal(response.status, 200);
    if (path === "/") assert.match(await response.text(), /myIbadah/);
  });
}
test("Unknown prayer zones are rejected", async () => {
  assert.equal(
    (await fetch(origin + "/api/prayer-times?zone=BAD")).status,
    400,
  );
});
for (const zone of ["SGR01", "WLY01"]) {
  test("Live JAKIM schedule " + zone, async () => {
    const r = await fetch(origin + "/api/prayer-times?zone=" + zone);
    assert.equal(r.status, 200);
    const data = await r.json();
    assert.equal(data.zone, zone);
    const today = new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Asia/Kuala_Lumpur",
      dateStyle: "short",
    }).format(new Date());
    const day = data.days.find((row) => row.date === today);
    assert.match(day.hijri, /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(day.times.length, 6);
    assert.deepEqual(day.times, [...day.times].sort());
  });
}
test("Calendar alerts use Malaysia time and preserve recurrence", () => {
  const item = { id: "test", start: "2026-12-18T05:59", title: "Read, review" };
  const daily = decodeURIComponent(calendar(item, true));
  const single = decodeURIComponent(calendar(item));
  assert.match(daily, /DTSTART:20261217T215900Z/);
  assert.match(daily, /RRULE:FREQ=DAILY/);
  assert.match(daily, /TRIGGER:PT0M/);
  assert.doesNotMatch(single, /RRULE/);
  assert.match(single, /TRIGGER:-PT15M/);
  assert.equal(calendar({ ...item, start: "bad" }), undefined);
});

test("Home and inner pages share one ordered primary navigation", async () => {
  for (const path of [
    "/",
    "/read",
    "/read?juz=2",
    "/studio",
    "/learn",
    "/prayer-times",
  ]) {
    const html = await (await fetch(origin + path)).text();
    const primary =
      html.match(/<nav aria-label="Primary">([\s\S]*?)<\/nav>/)?.[1] ?? "";
    assert.deepEqual(
      Array.from(primary.matchAll(/href="\/?#([a-z]+)"/g), (m) => m[1]),
      ["home", "ibadah", "quran", "community"],
      path,
    );
    if (path === "/")
      assert.ok(
        html.includes("Open Quran") &&
          html.indexOf("Open Quran") < html.indexOf("Daily goals"),
      );
  }
});

test("Today offers a Quran shortcut before the reminder list", async () => {
  const html = await (await fetch(origin + "/")).text();
  const start = html.indexOf('aria-label="Today"');
  assert.ok(start > 0 && html.indexOf("Daily reminders") > start);
  assert.match(
    html.slice(start, html.indexOf("</aside>", start)),
    /href="\/read"/,
  );
});
