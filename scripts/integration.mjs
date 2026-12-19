import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import assert from "node:assert/strict";
import { Pool } from "pg";
const origin = "http://127.0.0.1:3220";
const local = new URL(process.env.DATABASE_URL);
if (
  local.hostname !== "127.0.0.1" ||
  local.port !== "55437" ||
  local.pathname !== "/mymuslim"
)
  throw Error("Requires isolated local database");
const db = new Pool({ connectionString: local.href });
const emails = [];
let server;
async function start(roles = {}) {
  server = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "-H",
      "127.0.0.1",
      "-p",
      "3220",
    ],
    {
      windowsHide: true,
      stdio: "inherit",
      env: {
        ...process.env,
        BETTER_AUTH_URL: origin,
        RESEND_API_KEY: "",
        MAIL_FROM: "",
        MOSQUE_FEED_URL: "",
        ...roles,
      },
    },
  );
  for (let i = 0; i < 60; i++) {
    if (server.exitCode !== null) throw Error("Local server did not start");
    try {
      if ((await fetch(origin + "/api/account")).ok) return;
    } catch {}
    await delay(250);
  }
  throw Error("Local start timeout");
}
async function stop() {
  if (server?.exitCode === null) {
    const closed = new Promise((resolve) => server.once("exit", resolve));
    server.kill();
    await closed;
  }
}
async function make(i) {
  const email = randomUUID() + "@example.com",
    password = randomUUID();
  emails.push(email);
  let cookie = "",
    id = "";
  const send = async (
    path,
    body,
    status = 200,
    method = body ? "POST" : "GET",
  ) => {
    const r = await fetch(origin + "/api/" + path, {
      method,
      headers: {
        origin,
        "content-type": "application/json",
        cookie,
        "x-profile": id,
      },
      body: JSON.stringify(body),
    });
    const data = await r.json();
    if (r.status !== status)
      throw Error(
        path +
          " " +
          r.status +
          " " +
          (data.error || data.message || "Unexpected status"),
      );
    if (path.startsWith("auth/"))
      cookie = r.headers
        .getSetCookie()
        .map((s) => s.split(";")[0])
        .join("; ");
    return data;
  };
  const auth = await send("auth/sign-up/email", {
    email,
    name: "Test " + i,
    password,
  });
  id = auth.user.id;
  assert.equal((await send("account")).profile.id, id);
  return { id, send, password, email };
}
try {
  await start();
  const a = await make(1),
    b = await make(2),
    c = await make(3);
  console.log("PASS authenticated sessions");
  const q = c;
  await q.send("account", { key: "myMuslim:owed", revision: 0, value: 2 });
  const imported = await q.send(
    "account",
    [
      ["myMuslim:owed", 5],
      ["myMuslim:paid", 4],
    ],
    200,
    "PUT",
  );
  assert.equal(imported.skipped, true);
  assert.deepEqual(
    (await q.send("account")).records.map((x) => x.value),
    [2],
  );
  await q.send("account", { key: "myMuslim:paid", revision: 0, value: 4 }, 409);
  console.log("PASS Qada import preserves both sides of a balance");
  await b.send(
    "account",
    {
      key: "myMuslim:location",
      revision: 0,
      value: { zone: "SGR01", area: "Kuala Lumpur" },
    },
    400,
  );
  await c.send("account", {
    key: "myMuslim:location",
    revision: 0,
    value: { zone: "SGR01", area: "Shah Alam" },
  });
  await c.send("account", {
    key: "myMuslim:solat-2026-12-18",
    revision: 0,
    value: { Subuh: { timing: "onTime", jemaah: true }, Asar: 3 },
  });
  await c.send("account", {
    key: "myMuslim:hidePrayerTotals",
    revision: 0,
    value: true,
  });
  const settings = {
    "myMuslim:adzanMutedDay": "2026-12-19",
    "myMuslim:adzan": {
      enabled: true,
      prayers: { subuh:true, zohor:true, asar:false, maghrib:true, isyak:true },
      sound:"madinah", sounds:{ subuh:"chime", isyak:"silent" },
      volume:0.6, gradual:true, leadMinutes:5,
      quiet:{ start:"22:00", end:"06:00" },
    },
    "myMuslim:quranGoals": {
      read: 7,
      recall: 3,
      lessons: 1,
      passage: { chapter: 112, first: 2, last: 4 },
    },
    "myMuslim:readingView": { focus: true, english: false },
    "myMuslim:quranJournal": {
      day: "2026-12-17",
      read: ["1:1"],
      recall: ["1:1"],
      lessons: ["madd"],
      cards: { "1:1": { level: 1, due: "2026-12-18" } },
      history: {},
    },
  };
  for (const [key, value] of Object.entries(settings))
    await c.send("account", { key, value, revision: 0 });
  await c.send(
    "account",
    {
      key: "myMuslim:quranJournal",
      revision: 1,
      value: { ...settings["myMuslim:quranJournal"], read: ["1:8"] },
    },
    400,
  );
  await c.send("account", {key:"myMuslim:adzan",revision:1,value:{...settings["myMuslim:adzan"],quiet:{start:"22:00",end:"22:00"}}},400);
  const synced = (await c.send("account")).records;
  for (const [key, value] of Object.entries(settings))
    assert.deepEqual(synced.find((row) => row.key === key).value, value);
  assert.equal(
    synced.find((r) => r.key.includes("solat-")).value.Subuh.jemaah,
    true,
  );
  assert.equal(
    synced.find((r) => r.key.endsWith("location")).value.zone,
    "SGR01",
  );
  const endpoint = "https://fcm.googleapis.com/fcm/send/" + randomUUID();
  await c.send("notifications", { action: "test", endpoint }, 404);
  const sub = {
    endpoint,
    start: "22:00",
    end: "06:00",
    prayers: true,
    family: true,
    keys: { auth: "a".repeat(22), p256dh: "b".repeat(87) },
  };
  await c.send("notifications", { ...sub, end: "22:00" }, 400);
  await c.send("notifications", sub);
  assert.equal(
    (await c.send("notifications", { action: "status", endpoint })).family,
    true,
  );
  assert.equal(
    (await c.send("notifications", { action: "status", endpoint })).prayers,
    true,
  );
  assert.equal(
    await b.send("notifications", { action: "status", endpoint }),
    null,
  );
  await c.send("notifications", { action: "unsubscribe", endpoint });
  assert.equal(
    await c.send("notifications", { action: "status", endpoint }),
    null,
  );
  console.log(
    "PASS confirmed district, prayer details, privacy, alert preferences and unsubscribe",
  );
  const key = "myMuslim:tasbih";
  await a.send("account", { key, value: 31, revision: 0 });
  await a.send("account", { key, value: 33, revision: 0 }, 409);
  assert.equal((await b.send("account")).records.length, 0);
  await a.send(
    "account",
    [
      [key, 88],
      [
        "myMuslim:goals",
        [{ id: "g", title: "Read", time: "12:05", category: "Al-Quran" }],
      ],
    ],
    200,
    "PUT",
  );
  assert.equal(
    (await a.send("account")).records.find((x) => x.key === key).value,
    31,
  );
  await a.send("account", {
    key: "myMuslim:events",
    value: [
      {
        id: "f",
        title: "Talk",
        mosque: "Masjid",
        speaker: "",
        start: "2027-01-01T19:30",
      },
    ],
    revision: 0,
  });
  console.log("PASS privacy, optimistic concurrency, guest import and events");
  await a.send("circle", { action: "create", name: "Family" });
  const read = { action: "read" };
  const circle = (await a.send("circle", read)).id;
  const familyKey = "myMuslim:juzPin-2";
  const pin = { circle, cycle: 1, chapter: 2, verse: 150 };
  await b.send(
    "account",
    { key: familyKey, value: { ...pin, verse: 141 }, revision: 0 },
    400,
  );
  await b.send("account", { key: familyKey, value: pin, revision: 0 });
  assert.deepEqual(
    (await b.send("account")).records.find((r) => r.key === familyKey).value,
    pin,
  );
  assert.ok(
    !(await a.send("account")).records.some((r) => r.key === familyKey),
  );
  assert.ok(!JSON.stringify(await a.send("circle", read)).includes(familyKey));
  console.log("PASS family pins are private and validated by juz");
  const invite = (name) => a.send("circle", { action: "invite", circle, name });
  const first = await invite("First"),
    second = await invite("Second"),
    third = await invite("Third");
  const board = () => a.send("circle", read);
  assert.equal((await board()).invites.length, 3);
  assert.ok(!JSON.stringify(await board()).includes(second.token));
  await a.send("circle", { action: "revoke", circle, invite: first.id });
  await b.send("circle", { action: "join", token: first.token }, 400);
  await db.query(
    "update circle_invites set expires=now()-interval '1 minute' where id=$1",
    [third.id],
  );
  await b.send("circle", { action: "join", token: third.token }, 400);
  await b.send("circle", { action: "join", token: second.token });
  await c.send("circle", { action: "join", token: second.token }, 400);
  const pending = await invite("Pending");
  const nightAPI = (who, action, data = {}, status = 200) =>
    who.send("surah-night", { circle, action, ...data }, status);
  const setup = {
    chapter: 67,
    ends: [5, 10, 15, 20, 25, 30],
    starts: new Date(Date.now() + 28800000).toISOString().slice(0, 16),
    weekly: true,
  };
  await nightAPI(c, "read", {}, 403);
  await nightAPI(b, "create", setup, 403);
  await nightAPI(a, "create", { ...setup, ends: [5, 5, 30] }, 400);
  const night = (await nightAPI(a, "create", setup)).id;
  await nightAPI(a, "create", setup, 409);
  const turn = { night, first: 6, version: 1 };
  const snap = async (who) => (await nightAPI(who, "read")).turns[1];
  const raceNight = await Promise.allSettled([
    nightAPI(a, "take", turn),
    nightAPI(b, "take", turn),
  ]);
  assert.equal(raceNight.filter((x) => x.status === "fulfilled").length, 1);
  const [holder, recipient] = (await snap(a)).reader === a.id ? [a, b] : [b, a];
  const change = async (who, action, data = {}, status = 200) =>
    nightAPI(
      who,
      action,
      { ...turn, version: (await snap(who)).version, ...data },
      status,
    );
  await change(recipient, "finish", {}, 409);
  await change(holder, "offer", { to: recipient.id, next: 11 }, 400);
  await change(holder, "offer", { to: recipient.id, next: 9 });
  await change(recipient, "decline");
  assert.equal((await snap(a)).reader, holder.id);
  await change(holder, "offer", { to: recipient.id, next: 9 });
  await change(holder, "cancel");
  await change(recipient, "accept", {}, 409);
  await change(holder, "offer", { to: recipient.id, next: 9 });
  await change(recipient, "accept");
  assert.equal((await snap(recipient)).resume, 9);
  assert.equal((await snap(holder)).resume, 6);
  await change(recipient, "finish");
  await change(recipient, "finish", {}, 409);
  assert.equal(
    (await nightAPI(a, "read")).turns.filter((x) => x.done).length,
    1,
  );
  assert.equal((await boardForTest()).completed.length, 0);
  function boardForTest() {
    return a.send("circle", read);
  }
  await change(recipient, "undo");
  await change(recipient, "release");
  await change(b, "take");
  await change(b, "mark", { next: 8 }, 400);
  await change(b, "mark", { next: 10 });
  assert.equal((await snap(b)).marker, 10);
  assert.equal((await snap(a)).marker, null);
  await change(b, "reopen", {}, 403);
  await change(b, "offer", { to: a.id, next: 9 });
  const staleTurn = { ...turn, version: (await snap(b)).version };
  await change(a, "reopen");
  await nightAPI(a, "accept", staleTurn, 409);
  await nightAPI(b, "finish", staleTurn, 409);
  const free = await snap(a);
  assert.deepEqual(
    [free.reader, free.resume, free.recipient, free.marker],
    [null, 9, null, null],
  );
  const notice = (await nightAPI(b, "read")).notices[0];
  assert.equal(notice.first, 6);
  assert.deepEqual((await nightAPI(a, "read")).notices, []);
  await change(b, "dismiss", { notice: notice.id });
  assert.deepEqual((await nightAPI(b, "read")).notices, []);
  await change(b, "take");
  assert.equal((await snap(b)).marker, null);
  await change(a, "reopen");
  await change(b, "take");
  assert.deepEqual((await nightAPI(b, "read")).notices, []);
  await change(b, "finish");
  await change(a, "reopen", {}, 409);
  await change(b, "undo");
  console.log(
    "PASS private markers, owner recovery, stale edits and private notices",
  );
  await nightAPI(b, "close", { night }, 403);
  console.log(
    "PASS Surah Night membership, boundaries, race, decline, cancel, transfer, privacy, completion and undo",
  );
  assert.equal((await b.send("circle", read)).invites.length, 0);
  await b.send("circle", { action: "revoke", circle, invite: pending.id }, 403);
  const act = (user, action, extra = {}, status = 200) =>
    user.send("circle", { action, circle, cycle: 1, juz: 1, ...extra }, status);
  await act(c, "reserve", {}, 403);
  const race = await Promise.allSettled([act(a, "reserve"), act(b, "reserve")]);
  assert.equal(race.filter((x) => x.status === "fulfilled").length, 1);
  assert.match(race.find((x) => x.status === "rejected").reason.message, /409/);
  const [winner, other] = race[0].status === "fulfilled" ? [a, b] : [b, a];
  await act(other, "release", {}, 409);
  await act(other, "mark", { done: true }, 409);
  await act(winner, "offer", { target: c.id }, 409);
  await act(winner, "offer", { target: other.id });
  await act(other, "decline", { target: winner.id });
  await act(winner, "offer", { target: other.id });
  await act(winner, "cancel", { target: other.id });
  await act(other, "accept", { target: winner.id }, 409);
  await act(winner, "offer", { target: other.id, nextAyah: "2:142" }, 400);
  await act(winner, "offer", { target: other.id, nextAyah: "2:100" });
  assert.equal((await other.send("circle", read)).reserved[0].offered, "2:100");
  await act(other, "accept", { target: winner.id });
  assert.equal(
    (await other.send("circle", read)).reserved[0].starting,
    "2:100",
  );
  assert.equal((await winner.send("circle", read)).reserved[0].starting, null);
  await act(winner, "mark", { done: true }, 409);
  await act(other, "mark", { done: true });
  await act(winner, "reserve", {}, 409);
  const completed = (await board()).completed;
  assert.equal(completed.length, 1);
  assert.equal("author" in completed[0], false);
  await act(other, "mark", { done: false });
  await act(a, "reserve");
  await act(a, "release");
  await act(a, "reserve");
  await act(a, "mark", { done: true });
  await act(b, "mark", { done: false }, 409);
  await act(b, "reserve", { juz: 2 });
  await act(a, "remove", { target: b.id });
  assert.equal((await snap(a)).reader, null);
  await db.query(
    "update surah_nights set starts=now()-interval '8 days' where id=$1",
    [night],
  );
  const { advanceWeekly } = await import("./weekly.mjs");
  await advanceWeekly(db, night);
  assert.equal((await snap(a)).resume, 9);
  await db.query("update surah_turns set done=true where night=$1", [night]);
  await advanceWeekly(db, night);
  const fresh = await nightAPI(a, "read");
  assert.ok(
    fresh.turns.every((t) => !t.done && !t.reader && t.resume === t.first),
  );
  assert.ok(Date.parse(fresh.starts) > Date.now() - 86400000 * 2);
  await nightAPI(a, "take", turn, 409);
  console.log(
    "PASS weekly rollover protects unfinished turns and rejects stale edits",
  );
  await nightAPI(a, "close", { night });
  assert.equal(await nightAPI(a, "read"), null);
  assert.equal((await board()).reserved.length, 0);
  await act(b, "reserve", {}, 403);
  await act(a, "reserve", { juz: 3 });
  await act(a, "reset");
  await act(a, "mark", { juz: 3, done: true }, 409);
  assert.equal((await board()).reserved.length, 0);
  assert.equal((await board()).completed.length, 0);
  await c.send("circle", { action: "join", token: pending.token });
  await act(c, "reserve", { cycle: 2 });
  await act(c, "leave");
  assert.equal((await board()).reserved.length, 0);
  console.log(
    "PASS independent invitations, expiry, race, handoff, privacy, release, removal and reset",
  );
  await a.send(
    "notifications",
    { action: "status", endpoint: "https://example.com/invalid" },
    400,
  );
  // The Quran-focused build retired the committee events API.
  assert.equal((await fetch(origin + "/api/events")).status, 404);
  console.log("PASS retired committee API is unavailable");
  await a.send("auth/sign-out", {});
  assert.equal((await a.send("account")).profile, null);
  await a.send("auth/sign-in/email", { email: a.email, password: a.password });
  assert.equal((await a.send("account")).records.length, 3);
  await a.send("auth/delete-user", { password: a.password });
  assert.equal(
    (await db.query("select * from personal where uid=$1", [a.id])).rowCount,
    0,
  );
  console.log(
    "PASS sign-out, sign-in, account deletion and cascading privacy cleanup",
  );
} finally {
  await stop();
  await db.query('delete from "user" where email=any($1)', [emails]);
  await db.end();
}
