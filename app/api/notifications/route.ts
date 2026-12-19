import { z } from "zod";
import { db } from "@/server/auth";
import { json, protect, error } from "@/server/http";
const endpoint = z
  .url()
  .max(3000)
  .refine((raw) => {
    const u = new URL(raw);
    return (
      u.protocol === "https:" &&
      !u.username &&
      !u.password &&
      !u.port &&
      [
        "fcm.googleapis.com",
        "updates.push.services.mozilla.com",
        "web.push.apple.com",
        "notify.windows.com",
      ].some((h) => u.hostname === h || u.hostname.endsWith("." + h))
    );
  });
const time = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
  .nullable();
export const POST = protect(async (r, id) => {
  const body = await r.json();
  if (body.action === "test") {
    const url = endpoint.parse(body.endpoint);
    const sub = (
      await db.query(
        "select endpoint,keys from subscriptions where uid=$1 and endpoint=$2",
        [id, url],
      )
    ).rows[0];
    if (!sub) return error("Enable alerts first.", 404);
    const {
      VAPID_SUBJECT: subject,
      VAPID_PUBLIC_KEY: publicKey,
      VAPID_PRIVATE_KEY: privateKey,
    } = process.env;
    if (!subject || !publicKey || !privateKey)
      return error("Test alerts need the web service VAPID keys.", 503);
    const claim = await db.query(
      "insert into deliveries(endpoint,tag) values($1,$2) on conflict do nothing returning tag",
      [url, "test-" + Math.floor(Date.now() / 30000)],
    );
    if (!claim.rowCount)
      return error("Wait 30 seconds before testing again.", 429);
    try {
      const push = await import("web-push");
      await push.sendNotification(
        sub,
        JSON.stringify({ kind: "test", tag: "myMuslim-test" }),
        {
          TTL: 60,
          timeout: 8000,
          vapidDetails: { subject, publicKey, privateKey },
        },
      );
      return json({ ok: true });
    } catch {
      return error(
        "Push service did not accept the alert. Try re-enabling it.",
        502,
      );
    }
  }
  if (body.action === "unsubscribe" || body.action === "status") {
    const url = endpoint.parse(body.endpoint);
    if (body.action === "status")
      return json(
        (
          await db.query(
            "select quiet_start,quiet_end,prayers,family from subscriptions where uid=$1 and endpoint=$2",
            [id, url],
          )
        ).rows[0] || null,
      );
    await db.query("delete from subscriptions where uid=$1 and endpoint=$2", [
      id,
      url,
    ]);
    return json({ ok: true });
  }
  if (
    !process.env.VAPID_PUBLIC_KEY ||
    !process.env.VAPID_PRIVATE_KEY ||
    !process.env.VAPID_SUBJECT
  )
    return error("Push unavailable", 503);
  const s = z
    .object({
      endpoint,
      keys: z.object({
        p256dh: z.string().regex(/^[\w-]{87}$/),
        auth: z.string().regex(/^[\w-]{22}$/),
      }),
      start: time,
      end: time,
      prayers: z.boolean(),
      family: z.boolean().default(false),
    })
    .parse(body);
  if (!!s.start !== !!s.end || (s.start && s.start === s.end))
    return error("Select both quiet times");
  const result = await db.query(
    "insert into subscriptions(endpoint,keys,uid,quiet_start,quiet_end,prayers,family) values($1,$2,$3,$4,$5,$6,$7) on conflict(endpoint) do update set quiet_start=$4,quiet_end=$5,prayers=$6,family=$7,keys=$2 where subscriptions.uid=$3",
    [s.endpoint, s.keys, id, s.start, s.end, s.prayers, s.family],
  );
  return result.rowCount
    ? json({ ok: true })
    : error("Remove the previous subscription in browser settings first", 409);
});
