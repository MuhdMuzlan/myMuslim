import { z } from "zod";
import { db, configured } from "@/server/auth";
import { json, error, protect, roles, transaction } from "@/server/http";
const field = z.string().trim().min(1).max(100);
const event = z.object({
  mosque: field,
  title: field,
  speaker: z.string().max(100).default(""),
  start: z.iso
    .datetime({ local: true, precision: -1 })
    .refine((v) => v.length === 16),
  donation: z
    .url()
    .max(500)
    .refine((raw) => {
      const u = new URL(raw);
      return u.protocol === "https:" && !u.username && !u.password;
    })
    .optional(),
});
const item = event
  .omit({ donation: true })
  .extend({ id: field, cancelled: z.boolean().optional() });
export async function GET() {
  const url = process.env.MOSQUE_FEED_URL;
  const cancelled = new Set<string>();
  const events = new Map<string, unknown>();
  let unavailable = false;
  if (url)
    try {
      const source = new URL(url);
      if (source.protocol !== "https:") throw Error();
      const response = await fetch(source, {
        redirect: "error",
        signal: AbortSignal.timeout(6000),
        next: { revalidate: 300 },
      });
      if (!response.ok) throw Error();
      const data = z
        .array(item)
        .max(500)
        .parse(await response.json());
      for (const e of data) {
        if (e.cancelled) {
          events.delete(e.id);
          cancelled.add("feed-" + e.id);
        } else {
          cancelled.delete("feed-" + e.id);
          events.set(e.id, {
            ...e,
            id: "feed-" + e.id,
            source: source.hostname,
          });
        }
      }
    } catch {
      unavailable = true;
    }
  if (configured)
    try {
      const withdrawn = await db.query(
        "select distinct h.programme from programme_history h join programmes p on p.id=h.programme where h.action='approved' and p.status='cancelled' and p.details->>'start'>=to_char(now() at time zone 'Asia/Kuala_Lumpur','YYYY-MM-DD') limit 500",
      );
      for (const row of withdrawn.rows) cancelled.add(row.programme);
      const result = await db.query(
        "select id,details from programmes where status='approved' and details->>'start'>=to_char(now() at time zone 'Asia/Kuala_Lumpur','YYYY-MM-DD\"T\"HH24:MI') order by details->>'start' limit 100",
      );
      for (const row of result.rows)
        events.set("local-" + row.id, {
          ...row.details,
          id: row.id,
          source: "Committee",
        });
    } catch {
      unavailable = true;
    }
  return json({
    events: Array.from(events.values()),
    cancelled: [...cancelled],
    unavailable,
    checked: new Date().toISOString(),
  });
}
export const POST = protect(async (r, id) => {
  const { editor, reviewer } = roles(id);
  if (!editor && !reviewer) return error("Committee access required", 403);
  const body = await r.json();
  if (body.action === "list")
    return json(
      (
        await db.query(
          "select * from programmes where (author=$1 or $2) and status in ('pending','approved') order by changed desc limit 100",
          [id, reviewer],
        )
      ).rows,
    );
  if (body.action === "propose" && editor) {
    const details = event.parse(body.details);
    await db.query("insert into programmes(author,details) values($1,$2)", [
      id,
      details,
    ]);
    return json({ ok: true });
  }
  const action = z.enum(["approved", "cancelled"]).parse(body.action);
  const key = z.uuid().parse(body.id);
  return transaction(async (c) => {
    const result = await c.query(
      "update programmes set status=$1,changed=now(),reviewer=case when $1='approved' then $2 else reviewer end where id=$3 and (($1='approved' and status='pending' and author<>$2 and $4) or ($1='cancelled' and (author=$2 or $4))) returning id",
      [action, id, key, reviewer],
    );
    if (!result.rowCount) return error("Independent reviewer required", 403);
    await c.query(
      "insert into programme_history(programme,actor,action) values($1,$2,$3)",
      [key, id, action],
    );
    return json({ ok: true });
  });
});
