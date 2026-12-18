import { json, error, protect, transaction } from "@/server/http";
import { chapterCatalog } from "@/lib/quran-data.json";
import { z } from "zod";
const num = z.number().int().positive().max(286);
const input = z.object({
  action: z.enum([
    "read",
    "create",
    "close",
    "take",
    "release",
    "offer",
    "cancel",
    "accept",
    "decline",
    "finish",
    "undo",
    "reopen",
    "mark",
    "dismiss",
  ]),
  notice: z.uuid().optional(),
  circle: z.uuid(),
  night: z.uuid().optional(),
  first: num.optional(),
  version: z.number().int().positive().optional(),
  chapter: num.max(114).optional(),
  ends: z.array(num).min(1).max(30).optional(),
  starts: z.iso.datetime({ local: true, precision: -1 }).optional(),
  weekly: z.boolean().optional(),
  to: z.string().max(150).optional(),
  next: num.optional(),
});
export const POST = protect(async (req, uid) => {
  const b = input.parse(await req.json());
  return transaction(async (c) => {
    const circle = (
      await c.query("select owner from circles where id=$1 for update", [
        b.circle,
      ])
    ).rows[0];
    const member = async (id: string) =>
      (
        await c.query("select 1 from members where circle=$1 and uid=$2", [
          b.circle,
          id,
        ])
      ).rowCount === 1;
    if (!circle || !(await member(uid)))
      return error("Circle membership required", 403);
    const owner = uid === circle.owner;
    const n = (
      await c.query(
        "select id,chapter,starts,weekly from surah_nights where circle=$1 for update",
        [b.circle],
      )
    ).rows[0];
    const stale = () =>
      error("This turn has changed. Review the updated board.", 409);
    if (b.action === "read") {
      if (!n) return json(null);
      const turns = (
        await c.query(
          `select first,last,done,version, case when reader=$2 then marker end as marker,
 case when not done or reader=$2 then reader end as reader,
 case when reader=$2 or recipient=$2 then recipient end as recipient,
 case when reader=$2 or recipient=$2 then offered end as offered,
 case when reader=$2 or reader is null then resume else first end as resume
 from surah_turns where night=$1 order by first`,
          [n.id, uid],
        )
      ).rows;
      const notices = (
        await c.query(
          "select id,first from turn_notices where night=$1 and uid=$2 order by first",
          [n.id, uid],
        )
      ).rows;
      return json({ ...n, turns, notices });
    }
    if (b.action === "create") {
      if (!owner)
        return error("Only the circle owner can schedule a session.", 403);
      if (n) return stale();
      const { ends, chapter, starts } = b;
      if (
        !chapter ||
        !ends ||
        !starts ||
        starts.length !== 16 ||
        ends.at(-1) !== chapterCatalog[chapter - 1].verseCount ||
        ends.some((v, i) => i > 0 && v <= ends[i - 1])
      )
        return error("Each ayah needs exactly one turn.");
      const time = new Date(starts + "+08:00");
      if (!Number.isFinite(+time) || +time < Date.now() - 900000)
        return error("Choose now or a future time in Malaysia.");
      const id = (
        await c.query(
          "insert into surah_nights(circle,chapter,starts,weekly) values($1,$2,$3,$4) returning id",
          [b.circle, chapter, time, b.weekly ?? false],
        )
      ).rows[0].id;
      let first = 1;
      for (const last of ends) {
        await c.query(
          "insert into surah_turns(night,first,last,resume) values($1,$2,$3,$2)",
          [id, first, last],
        );
        first = last + 1;
      }
      return json({ id });
    }
    if (!n || b.night !== n.id) return stale();
    if (b.action === "dismiss") {
      await c.query(
        "delete from turn_notices where id=$1 and uid=$2 and night=$3",
        [b.notice, uid, n.id],
      );
      return json({ ok: true });
    }
    if (b.action === "close") {
      if (!owner) return error("Owner access required", 403);
      await c.query("delete from surah_nights where id=$1", [n.id]);
      return json({ ok: true });
    }
    const key = [n.id, b.first];
    const t = (
      await c.query(
        "select * from surah_turns where night=$1 and first=$2 for update",
        key,
      )
    ).rows[0];
    if (!t || t.version !== b.version) return stale();
    const mine = t.reader === uid;
    const update = (sql: string, args: unknown[] = []) =>
      c.query(
        "update surah_turns set version=version+1," +
          sql +
          " where night=$1 and first=$2",
        [...key, ...args],
      );
    const clear = "recipient=null,offered=null,offered_at=null";
    if (b.action === "undo") {
      if (!t.done || (!mine && !owner)) return stale();
      await update("done=false");
    } else if (t.done) return stale();
    else if (b.action === "mark") {
      if (!mine || t.recipient) return stale();
      if (b.next !== undefined && (b.next < t.resume || b.next > t.last))
        return error("Choose an ayah in this turn.");
      await c.query(
        "update surah_turns set marker=$3 where night=$1 and first=$2",
        [...key, b.next ?? null],
      );
    } else if (b.action === "reopen") {
      if (!owner) return error("Owner access required", 403);
      if (!t.reader || mine) return stale();
      await c.query(
        "insert into turn_notices(uid,night,first) values($1,$2,$3) on conflict(uid,night,first) do update set id=gen_random_uuid()",
        [t.reader, ...key],
      );
      await update(clear + ",reader=null");
    } else if (b.action === "take") {
      if (t.reader) return stale();
      await update("reader=$3", [uid]);
    } else if (b.action === "accept" || b.action === "decline") {
      if (t.recipient !== uid || !t.reader) return stale();
      await update(
        clear +
          (b.action === "accept" ? ",reader=recipient,resume=offered" : ""),
      );
    } else if (!mine) return stale();
    else if (b.action === "cancel" && t.recipient) await update(clear);
    else if (t.recipient) return stale();
    else if (b.action === "release") await update("reader=null");
    else if (b.action === "finish") await update("done=true");
    else if (b.action === "offer") {
      if (
        !b.to ||
        b.to === uid ||
        !(await member(b.to)) ||
        !b.next ||
        b.next < t.resume ||
        b.next > t.last
      )
        return error("Check the next ayah and recipient.");
      await update("recipient=$3,offered=$4,offered_at=now()", [b.to, b.next]);
    } else return stale();
    if (b.action === "take" || b.action === "accept") {
      await c.query(
        "delete from turn_notices where night=$1 and first=$2 and uid=$3",
        [...key, uid],
      );
    }
    return json({ ok: true });
  });
});
