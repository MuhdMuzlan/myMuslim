import { advanceWeekly } from "./weekly.mjs";
import { Pool } from "pg";
import { createHash } from "node:crypto";
import { sendNotification, setVapidDetails } from "web-push";
import { alerts, malaysia } from "./schedule.mjs";
for (const key of [
  "DATABASE_URL",
  "BETTER_AUTH_URL",
  "VAPID_SUBJECT",
  "VAPID_PUBLIC_KEY",
  "VAPID_PRIVATE_KEY",
])
  if (!process.env[key]) throw Error("Missing " + key);
setVapidDetails(
  process.env.VAPID_SUBJECT,
  process.env.VAPID_PUBLIC_KEY,
  process.env.VAPID_PRIVATE_KEY,
);
const db = new Pool({ connectionString: process.env.DATABASE_URL, max: 6 });
const cache = new Map();
async function schedule(zone, now) {
  const key = zone + "-" + malaysia(now).slice(0, 10);
  if (cache.has(key)) return cache.get(key);
  const result = fetch(
    new URL(
      "/api/prayer-times?zone=" + encodeURIComponent(zone),
      process.env.BETTER_AUTH_URL,
    ),
    { signal: AbortSignal.timeout(10000) },
  )
    .then(async (r) => {
      if (!r.ok) throw Error();
      return (await r.json()).days;
    })
    .catch(() => {
      cache.delete(key);
      console.warn("Schedule unavailable, retrying next tick");
      return [];
    });
  cache.set(key, result);
  return result;
}
async function dispatch(s, now) {
  const days =
    s.prayers && s.record.location?.zone
      ? await schedule(s.record.location.zone, now)
      : [];
  for (const [key, kind, meta] of alerts(s, s.record, days, now)) {
    const tag = createHash("sha256").update(key).digest("hex");
    const claim = await db.query(
      "insert into deliveries(endpoint,tag) select endpoint,$2 from subscriptions where endpoint=$1 and uid=$3 on conflict do nothing returning tag",
      [s.endpoint, tag, s.uid],
    );
    if (!claim.rowCount) continue;
    try {
      await sendNotification(
        { endpoint: s.endpoint, keys: s.keys },
        JSON.stringify({ kind, tag, ...(meta || {}) }),
        { TTL: 120, timeout: 8000 },
      );
    } catch (e) {
      if ([404, 410].includes(e.statusCode))
        await db.query("delete from subscriptions where endpoint=$1", [
          s.endpoint,
        ]);
      else {
        console.warn("Notification failed", e.statusCode || "network");
        await db.query("delete from deliveries where endpoint=$1 and tag=$2", [
          s.endpoint,
          tag,
        ]);
      }
    }
  }
}
async function tick() {
  const now = new Date();
  await advanceWeekly(db);
  const { rows } = await db.query(
    "select s.*,coalesce((select jsonb_object_agg(substr(p.key,10),p.value) from personal p where p.uid=s.uid and p.key in ('myMuslim:location','myMuslim:adzan','myMuslim:adzanMutedDay')),'{}'::jsonb) as record from subscriptions s",
  );
  if (rows.some((s) => s.family)) {
    const due =
      await db.query(`select uid,kind,id,to_char(at_time at time zone 'Asia/Kuala_Lumpur','YYYY-MM-DD"T"HH24:MI') as at from (
 select recipient uid,'handoff' kind,assignment::text id,offered_at at_time from juz_reservations where recipient is not null
 union all select recipient,'handoff',night::text||'-'||first,offered_at from surah_turns where recipient is not null
 union all select m.uid,'night',n.id::text,n.starts from surah_nights n join members m on m.circle=n.circle where exists(select 1 from surah_turns t where t.night=n.id and not done)
 ) q where at_time between now()-interval '3 minutes' and now()`);
    for (const s of rows)
      if (s.family) s.familyDue = due.rows.filter((x) => x.uid === s.uid);
  }
  for (let i = 0; i < rows.length; i += 12)
    await Promise.all(rows.slice(i, i + 12).map((s) => dispatch(s, now)));
  await db.query(
    "delete from deliveries where created<now()-interval '3 days'",
  );
  if (cache.size > 120) cache.clear();
}
if (process.argv.includes("--once")) {
  try {
    await tick();
    console.log("Worker cycle complete");
  } finally {
    await db.end();
  }
} else {
  async function loop() {
    try {
      await tick();
    } catch {
      console.error("Worker failed, retrying");
    }
    setTimeout(loop, 30000);
  }
  await loop();
}
